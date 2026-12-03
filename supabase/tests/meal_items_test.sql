-- Rzeczy w posiłkach: dodatki do wyboru w przepisie, produkty dopisane w planie, przekąski, sync.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('bbbbbbbb-1111-1111-1111-111111111111', 'e1@example.com'),
  ('bbbbbbbb-2222-2222-2222-222222222222', 'e2@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"bbbbbbbb-1111-1111-1111-111111111111"}', false);
select public.create_household('Dodatki', 'E1') as hid \gset
select id as twarog from public.ingredients where name = 'Twaróg półtłusty' and household_id is null \gset
select id as maka from public.ingredients where household_id is null order by name limit 1 \gset

select public.save_recipe(
  '{"name":"Naleśniki","servings":2,"prep_minutes":20,"shelf_life_days":2,"meal_types":["sniadanie"]}'::jsonb,
  jsonb_build_array(
    jsonb_build_object('ingredient_id', :'maka', 'amount', 100, 'unit', 'g'),
    jsonb_build_object('ingredient_id', :'twarog', 'amount', 200, 'unit', 'g', 'serve_with', true))
) as recipe \gset
select tests.check((select serve_with from public.recipe_ingredients where recipe_id = :'recipe' and ingredient_id = :'twarog'), 'twaróg zapisany jako dodatek do podania');
select tests.check((select not serve_with from public.recipe_ingredients where recipe_id = :'recipe' and ingredient_id = :'maka'), 'zwykły składnik bez flagi');

select id as me from public.household_members where household_id = :'hid' \gset
update public.household_members set default_servings = 1.5 where id = :'me';
select tests.check((select default_servings from public.household_members where id = :'me') = 1.5, 'domyślne porcje domownika');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: 5 porcji domyślnie'
update public.household_members set default_servings = 5 where id = :'me';
\set ON_ERROR_STOP 1
insert into public.meal_items (household_id, date, slot, ingredient_id, amount, unit)
  values (:'hid', '2026-12-05', 'sniadanie', :'twarog', 100, 'g');
insert into public.meal_items (household_id, date, slot, recipe_id, member_id, amount, unit)
  values (:'hid', '2026-12-05', 'przekaska', :'recipe', :'me', 1, 'porcja');
select tests.check((select count(*) from public.meal_items) = 2, 'dodatki zapisane');
select tests.check((select snack_amount from public.ingredients where id = :'twarog') = 150, 'twaróg z katalogu nadaje się na przekąskę');
select now() as since \gset
delete from public.meal_items where slot = 'przekaska';
select tests.check(
  (select count(*) from jsonb_array_elements(public.sync_pull(:'since') -> 'deleted') d
    where d ->> 'table' = 'meal_items') = 1, 'usunięta przekąska trafia do synchronizacji');
select tests.check(jsonb_array_length(public.sync_pull(null) -> 'meal_items') = 1, 'sync_pull zwraca rzeczy w posiłkach');

\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: dodatek bez produktu i przepisu'
insert into public.meal_items (household_id, date, slot, amount, unit) values (:'hid', '2026-12-05', 'obiad', 1, 'g');
\set ON_ERROR_STOP 1

select null from set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-2222-2222-222222222222"}', false);
select public.create_household('Obcy', 'E2') as other \gset
select tests.check((select count(*) from public.meal_items) = 0, 'obcy nie widzi dodatków');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd RLS: cudzy przepis jako dodatek'
insert into public.meal_items (household_id, date, slot, recipe_id, amount, unit) values (:'other', '2026-12-05', 'obiad', :'recipe', 1, 'porcja');
\set ON_ERROR_STOP 1
reset role;
\echo 'meal_items_test: OK'
