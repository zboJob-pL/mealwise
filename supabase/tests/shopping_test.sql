\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('66666666-6666-6666-6666-666666666666', 's1@example.com'),
  ('77777777-7777-7777-7777-777777777777', 's2@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666"}', false);
select public.create_household('Zakupy', 'S1') as hid \gset
select id as onion from public.ingredients where name = 'Cebula' and household_id is null \gset
select id as rice from public.ingredients where name = 'Ryż biały' and household_id is null \gset
select id as egg from public.ingredients where name = 'Jajko' and household_id is null \gset
insert into public.shopping_lists (household_id) values (:'hid') returning id as list \gset

select public.sync_shopping_list(:'list', '2026-12-07', '2026-12-13', jsonb_build_array(
  jsonb_build_object('ingredient_id', :'onion', 'name', 'Cebula', 'quantity', '2 szt.', 'department', 'warzywa_owoce'),
  jsonb_build_object('ingredient_id', :'rice', 'name', 'Ryż biały', 'quantity', '400 g', 'department', 'suche')
)) is null as ok \gset
insert into public.shopping_items (list_id, name, manual) values (:'list', 'Papier do pieczenia', true);
update public.shopping_items set checked = true where ingredient_id = :'onion';

select public.sync_shopping_list(:'list', '2026-12-07', '2026-12-13', jsonb_build_array(
  jsonb_build_object('ingredient_id', :'onion', 'name', 'Cebula', 'quantity', '3 szt.', 'department', 'warzywa_owoce'),
  jsonb_build_object('ingredient_id', :'egg', 'name', 'Jajko', 'quantity', '6 szt.', 'department', 'nabial')
)) is null as ok \gset
select tests.check((select count(*) from public.shopping_items where list_id = :'list') = 3, 'lista: cebula, jajka, ręczna');
select tests.check((select checked and quantity = '3 szt.' from public.shopping_items where ingredient_id = :'onion'), 'odhaczenie zostało, ilość zaktualizowana');
select tests.check((select count(*) from public.shopping_items where manual) = 1, 'ręczna pozycja została');

-- lista z telefonu: id pozycji z telefonu i zakres (gotowanie w dniu)
select public.sync_shopping_list(:'list', '2026-12-07', '2026-12-09', jsonb_build_array(
  jsonb_build_object('id', 'abcdabcd-0000-4000-a000-000000000001', 'ingredient_id', :'rice', 'name', 'Ryż biały', 'quantity', '200 g', 'department', 'suche'),
  jsonb_build_object('ingredient_id', :'onion', 'name', 'Cebula', 'quantity', '1 szt.', 'department', 'warzywa_owoce')
), 'session', '2026-12-07') is null as ok \gset
select tests.check((select ingredient_id = :'rice' from public.shopping_items where id = 'abcdabcd-0000-4000-a000-000000000001'), 'id pozycji z telefonu');
select tests.check((select scope = 'session' and cook_date = '2026-12-07' from public.shopping_lists where id = :'list'), 'lista pamięta zakres');
select public.sync_shopping_list(:'list', '2026-12-07', '2026-12-09', jsonb_build_array(
  jsonb_build_object('id', 'abcdabcd-0000-4000-a000-000000000001', 'ingredient_id', :'rice', 'name', 'Ryż biały', 'quantity', '300 g', 'department', 'suche'),
  jsonb_build_object('ingredient_id', :'onion', 'name', 'Cebula', 'quantity', '1 szt.', 'department', 'warzywa_owoce')
), 'session', '2026-12-07') is null as ok \gset
select tests.check((select count(*) from public.shopping_items where list_id = :'list') = 3, 'drugie odświeżenie bez duplikatów');
select tests.check((select checked from public.shopping_items where ingredient_id = :'onion'), 'odhaczenie dalej zostaje');

select null from set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777"}', false);
select tests.check((select count(*) from public.shopping_items) = 0, 'obcy nie widzi listy');
select tests.check((select count(*) from public.shopping_lists) = 0, 'obcy nie widzi list');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: Lista nie istnieje (cudza)'
select public.sync_shopping_list(:'list', null, null, '[]'::jsonb);
\echo 'oczekiwany błąd RLS: pozycja na cudzej liście'
insert into public.shopping_items (list_id, name) values (:'list', 'hack');
\set ON_ERROR_STOP 1
reset role;
select tests.check((select count(*) from public.shopping_items where list_id = :'list') = 3, 'obcy nic nie zmienił');
\echo 'shopping_test: OK'
