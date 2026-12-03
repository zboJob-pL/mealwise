-- Testy: przepis zapisany w telefonie (id nadane w telefonie, ponowna wysyłka, składniki zostają).
\set ON_ERROR_STOP 1

insert into auth.users (id, email, raw_user_meta_data) values
  ('ffffffff-1111-1111-1111-111111111111', 'kucharz@example.com', '{"full_name":"Kucharz"}'),
  ('ffffffff-2222-2222-2222-222222222222', 'intruz@example.com', '{}');

set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"ffffffff-2222-2222-2222-222222222222"}', false);
select public.create_household('Dom intruza', 'Intruz') is not null as ok \gset
select null from set_config('request.jwt.claims', '{"sub":"ffffffff-1111-1111-1111-111111111111"}', false);
select public.create_household('Kuchnia', 'Kucharz') is not null as ok \gset

select id as cebula from public.ingredients where name = 'Cebula' and household_id is null \gset
select id as papryka from public.ingredients where name = 'Papryka czerwona' and household_id is null \gset
\set rid '''0f0f0f0f-0000-4000-a000-000000000001'''
\set i1 '''0f0f0f0f-0000-4000-a000-0000000000a1'''
\set i2 '''0f0f0f0f-0000-4000-a000-0000000000a2'''

-- nowy przepis z id z telefonu, wysłany dwa razy (zerwane połączenie)
select public.save_recipe(
  jsonb_build_object('id', :rid, 'name', 'Leczo offline', 'servings', 2, 'prep_minutes', 20, 'shelf_life_days', 3,
    'meal_types', jsonb_build_array('obiad'), 'kcal_per_serving', 300, 'total_grams', 800),
  jsonb_build_array(
    jsonb_build_object('id', :i1, 'ingredient_id', :'cebula', 'amount', 1, 'unit', 'szt.'),
    jsonb_build_object('id', :i2, 'ingredient_id', :'papryka', 'amount', 2, 'unit', 'szt.', 'serve_with', true))
) = :rid::uuid as same_id \gset
select public.save_recipe(
  jsonb_build_object('id', :rid, 'name', 'Leczo offline', 'servings', 2, 'prep_minutes', 20, 'shelf_life_days', 3,
    'meal_types', jsonb_build_array('obiad'), 'kcal_per_serving', 300, 'total_grams', 800),
  jsonb_build_array(
    jsonb_build_object('id', :i1, 'ingredient_id', :'cebula', 'amount', 1, 'unit', 'szt.'),
    jsonb_build_object('id', :i2, 'ingredient_id', :'papryka', 'amount', 2, 'unit', 'szt.', 'serve_with', true))
) is not null as ok \gset
select tests.check(:'same_id'::boolean, 'id z telefonu');
select tests.check((select count(*) from public.recipes where id = :rid) = 1, 'jeden przepis po ponownej wysyłce');
select tests.check((select count(*) from public.recipe_ingredients where recipe_id = :rid) = 2, 'dwa składniki');
select tests.check((select total_grams from public.recipes where id = :rid) = 800, 'total_grams zapisane');
select tests.check((select serve_with from public.recipe_ingredients where id = :i2), 'dodatek zapisany');

-- edycja: składnik i1 zostaje (to samo id, bez usunięcia), i2 znika
select coalesce(max(id), 0) as last_del from public.sync_deletions \gset
select public.save_recipe(
  jsonb_build_object('id', :rid, 'name', 'Leczo', 'servings', 2, 'prep_minutes', 20, 'shelf_life_days', 3,
    'meal_types', jsonb_build_array('obiad')),
  jsonb_build_array(jsonb_build_object('id', :i1, 'ingredient_id', :'cebula', 'amount', 3, 'unit', 'szt.'))
) is not null as ok \gset
select tests.check((select amount from public.recipe_ingredients where id = :i1) = 3, 'składnik zmieniony w miejscu');
select tests.check(not exists (select 1 from public.recipe_ingredients where id = :i2), 'usunięty składnik');
select tests.check((select total_grams from public.recipes where id = :rid) = 800, 'brak total_grams nie zeruje');
reset role;
select tests.check(not exists (select 1 from public.sync_deletions where id > :'last_del'::bigint
  and table_name = 'recipe_ingredients' and row_key = :i1), 'brak usunięcia dla zachowanego składnika');
select tests.check(exists (select 1 from public.sync_deletions where id > :'last_del'::bigint
  and table_name = 'recipe_ingredients' and row_key = :i2), 'usunięcie składnika trafia do telefonów');

-- intruz nie nadpisze przepisu ani składnika z innego domu
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"ffffffff-2222-2222-2222-222222222222"}', false);
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: zajęte id przepisu'
select public.save_recipe(
  jsonb_build_object('id', :rid, 'name', 'Hack', 'servings', 1, 'prep_minutes', 1, 'shelf_life_days', 1),
  '[]'::jsonb);
\echo 'oczekiwany błąd (albo pominięcie): cudzy składnik'
select public.save_recipe(
  jsonb_build_object('name', 'Moje', 'servings', 1, 'prep_minutes', 1, 'shelf_life_days', 1),
  jsonb_build_array(jsonb_build_object('id', :i1, 'ingredient_id', :'papryka', 'amount', 99, 'unit', 'szt.')));
\set ON_ERROR_STOP 1
reset role;
select tests.check((select name from public.recipes where id = :rid) = 'Leczo', 'intruz nie zmienił przepisu');
select tests.check((select amount from public.recipe_ingredients where id = :i1) = 3
  and (select ingredient_id from public.recipe_ingredients where id = :i1) = :'cebula', 'intruz nie zmienił składnika');
\echo 'recipes_offline_test: OK'
