-- Testy: gospodarstwa, zaproszenia, izolacja danych między gospodarstwami.
\set ON_ERROR_STOP 1

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'krzysiek@example.com', '{"full_name":"Krzysiek"}'),
  ('22222222-2222-2222-2222-222222222222', 'ania@example.com', '{}'),
  ('33333333-3333-3333-3333-333333333333', 'obcy@example.com', '{}');

do $$ begin
  assert (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'Krzysiek',
    'profil z full_name';
  assert (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222') = 'ania',
    'profil z e-maila';
end $$;

-- Krzysiek zakłada gospodarstwo
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);
select public.create_household('Dom', 'Krzysiek') as hid \gset

do $$ begin
  assert (select count(*) from public.households) = 1, 'widzi swoje gospodarstwo';
  assert (select role from public.household_members where user_id = auth.uid()) = 'owner', 'jest właścicielem';
end $$;

-- drugi create_household się nie uda
do $$ begin
  perform public.create_household('Drugi', 'K');
  raise exception 'powinno się nie udać';
exception when others then
  assert sqlerrm like 'Należysz już%', sqlerrm;
end $$;

-- przepis z globalnym składnikiem
insert into public.recipes (household_id, name, prep_minutes, fits_container)
values (:'hid', 'Kurczak z ryżem', 25, true) returning id as rid \gset
insert into public.recipe_ingredients (recipe_id, ingredient_id, amount, unit)
select :'rid', id, 500, 'g' from public.ingredients where name = 'Pierś z kurczaka' and household_id is null;

-- własny składnik gospodarstwa
insert into public.ingredients (household_id, name, department, kcal, protein, fat, carbs)
values (:'hid', 'Sos domowy', 'inne', 120, 2, 8, 10) returning id as own_ing \gset

-- nie wolno dodać składnika do katalogu globalnego ani edytować globalnego
do $$ begin
  insert into public.ingredients (household_id, name) values (null, 'Hack');
  raise exception 'powinno się nie udać';
exception when insufficient_privilege then null;
          when others then assert sqlerrm like '%row-level security%', sqlerrm;
end $$;
do $$ declare n int; begin
  update public.ingredients set kcal = 1 where household_id is null;
  get diagnostics n = row_count;
  assert n = 0, 'globalny katalog jest tylko do odczytu';
end $$;

-- zaproszenie
insert into public.invites (household_id, email) values (:'hid', 'ania@example.com') returning token as tok \gset

-- obcy nie widzi niczego z gospodarstwa
select null from set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', false);
do $$ begin
  assert (select count(*) from public.households) = 0, 'obcy: households';
  assert (select count(*) from public.recipes) = 0, 'obcy: recipes';
  assert (select count(*) from public.recipe_ingredients) = 0, 'obcy: recipe_ingredients';
  assert (select count(*) from public.invites) = 0, 'obcy: invites';
  assert (select count(*) from public.household_members) = 0, 'obcy: members';
  assert (select count(*) from public.ingredients where household_id is not null) = 0, 'obcy: własne składniki';
  assert (select count(*) from public.ingredients) > 50, 'obcy widzi katalog globalny';
end $$;
do $$ declare n int; begin
  update public.recipes set name = 'x';
  get diagnostics n = row_count;
  assert n = 0, 'obcy nie edytuje przepisów';
end $$;

-- podgląd zaproszenia działa bez członkostwa
select status from public.invite_preview(:'tok') \gset
select tests.check(:'status' = 'valid', 'invite valid');

-- obcy zakłada własne gospodarstwo i nie może użyć cudzego składnika w swoim przepisie
select public.create_household('Obcy dom', 'Obcy') as hid2 \gset
insert into public.recipes (household_id, name, prep_minutes) values (:'hid2', 'Test', 10) returning id as rid2 \gset
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: Składnik spoza gospodarstwa'
insert into public.recipe_ingredients (recipe_id, ingredient_id, amount, unit) values (:'rid2', :'own_ing', 1, 'g');
\set ON_ERROR_STOP 1

-- obcy nie może przyjąć zaproszenia, bo już ma gospodarstwo
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: Należysz już do gospodarstwa'
select public.accept_invite(:'tok', 'Obcy');
\set ON_ERROR_STOP 1

-- Ania przyjmuje zaproszenie
select null from set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', false);
select public.accept_invite(:'tok', 'Ania') = :'hid' as joined \gset
select tests.check(:'joined', 'Ania dołączyła');
do $$ begin
  assert (select count(*) from public.recipes) = 1, 'Ania widzi przepis gospodarstwa';
  assert (select role from public.household_members where user_id = auth.uid()) = 'member', 'Ania jest członkiem';
end $$;

-- członek nie może nadać sobie roli właściciela
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: Tylko właściciel może zmieniać role'
update public.household_members set role = 'owner' where user_id = auth.uid();
\set ON_ERROR_STOP 1
do $$ begin
  assert (select role from public.household_members where user_id = auth.uid()) = 'member', 'rola bez zmian';
end $$;

-- zaproszenie jest jednorazowe
select status from public.invite_preview(:'tok') \gset
select tests.check(:'status' = 'used', 'invite used');

-- domownik bez konta
insert into public.household_members (household_id, display_name) values (:'hid', 'Zosia');
do $$ begin
  assert (select count(*) from public.household_members) = 3, 'trzech domowników';
end $$;

-- zdjęcia: tylko we własnym folderze gospodarstwa
insert into storage.objects (bucket_id, name) values ('recipe-photos', :'hid' || '/a.jpg');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd RLS: zdjęcie w cudzym folderze'
insert into storage.objects (bucket_id, name) values ('recipe-photos', :'hid2' || '/b.jpg');
\set ON_ERROR_STOP 1

reset role;
do $$ begin
  assert (select count(*) from storage.objects) = 1, 'tylko jedno zdjęcie zapisane';
  assert (select count(*) from public.recipe_ingredients ri join public.recipes r on r.id = ri.recipe_id
          where r.name = 'Test') = 0, 'cudzy składnik nie trafił do przepisu';
end $$;
\echo 'core_test: OK'

-- save_recipe: tworzenie i edycja w jednej transakcji
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', false);
select public.save_recipe(
  jsonb_build_object('name', 'Leczo', 'servings', 4, 'prep_minutes', 30, 'shelf_life_days', 3,
    'fits_container', true, 'steps', jsonb_build_array('Pokrój', 'Duś'), 'tags', jsonb_build_array('wege'),
    'meal_types', jsonb_build_array('obiad', 'kolacja'), 'kcal_per_serving', 250),
  (select jsonb_agg(jsonb_build_object('ingredient_id', id, 'amount', 2, 'unit', 'szt.'))
   from public.ingredients where name in ('Cebula', 'Papryka czerwona') and household_id is null)
) as leczo \gset
select tests.check((select count(*) from public.recipe_ingredients where recipe_id = :'leczo') = 2, 'leczo: 2 składniki');
select tests.check((select steps[2] from public.recipes where id = :'leczo') = 'Duś', 'leczo: kroki');
select public.save_recipe(
  jsonb_build_object('id', :'leczo', 'name', 'Leczo z cukinią', 'servings', 4, 'prep_minutes', 30, 'shelf_life_days', 2),
  (select jsonb_agg(jsonb_build_object('ingredient_id', id, 'amount', 1, 'unit', 'szt.'))
   from public.ingredients where name = 'Cukinia' and household_id is null)
) is not null as ok \gset
select tests.check((select count(*) from public.recipe_ingredients where recipe_id = :'leczo') = 1, 'leczo: składniki podmienione');
select tests.check((select name from public.recipes where id = :'leczo') = 'Leczo z cukinią', 'leczo: nazwa');

-- obcy nie może edytować cudzego przepisu przez save_recipe
select null from set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', false);
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: Przepis nie istnieje'
select public.save_recipe(jsonb_build_object('id', :'leczo', 'name', 'Hack', 'servings', 1, 'prep_minutes', 1, 'shelf_life_days', 1), '[]'::jsonb);
\set ON_ERROR_STOP 1
reset role;
select tests.check((select name from public.recipes where id = :'leczo') = 'Leczo z cukinią', 'obcy nie zmienił przepisu');
\echo 'save_recipe: OK'
