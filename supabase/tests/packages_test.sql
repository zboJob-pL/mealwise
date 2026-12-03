-- Opakowania, spiżarnia i „mam w domu” na liście zakupów.
\set ON_ERROR_STOP 1
select tests.check((select package_label from public.ingredients where name = 'Passata pomidorowa' and household_id is null) = '700 g', 'katalog: passata 700 g');
select tests.check((select pantry from public.ingredients where name = 'Sól' and household_id is null), 'katalog: sól zwykle w domu');
select tests.check((select package_g from public.ingredients where name = 'Jajko' and household_id is null) > 0, 'katalog: jajka w opakowaniu');

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-1111-1111-111111111111', 'k1@example.com'),
  ('aaaaaaaa-2222-2222-2222-222222222222', 'k2@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-1111-1111-111111111111"}', false);
select public.create_household('Opakowania', 'K1') as hid \gset
select id as passata from public.ingredients where name = 'Passata pomidorowa' and household_id is null \gset
insert into public.household_ingredient_prefs (household_id, ingredient_id, pantry) values (:'hid', :'passata', true);
insert into public.shopping_lists (household_id) values (:'hid') returning id as list \gset

select public.sync_shopping_list(:'list', null, null, jsonb_build_array(jsonb_build_object(
  'ingredient_id', :'passata', 'name', 'Passata', 'quantity', '2 × 700 g', 'department', 'suche',
  'need', '1 kg', 'need_g', 1000, 'pantry', false))) is null as ok \gset
update public.shopping_items set have = true where list_id = :'list';
select public.sync_shopping_list(:'list', null, null, jsonb_build_array(jsonb_build_object(
  'ingredient_id', :'passata', 'name', 'Passata', 'quantity', '1 × 700 g', 'department', 'suche',
  'need', '500 g', 'need_g', 500, 'pantry', true))) is null as ok \gset
select tests.check((select have and not pantry and need = '500 g' and need_g = 500 from public.shopping_items where list_id = :'list'), 'mam w domu i sekcja zostają, ilość zaktualizowana');

select null from set_config('request.jwt.claims', '{"sub":"aaaaaaaa-2222-2222-2222-222222222222"}', false);
select tests.check((select count(*) from public.household_ingredient_prefs) = 0, 'obcy nie widzi ustawień produktów');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd RLS: ustawienie dla cudzego gospodarstwa'
insert into public.household_ingredient_prefs (household_id, ingredient_id, pantry) values (:'hid', :'passata', false);
\set ON_ERROR_STOP 1
reset role;
\echo 'packages_test: OK'
