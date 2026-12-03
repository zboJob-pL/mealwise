-- Synchronizacja z telefonem: sync_pull zwraca tylko zmiany gospodarstwa, usunięcia trafiają do sync_deletions.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('cccccccc-1111-1111-1111-111111111111', 's1@example.com'),
  ('cccccccc-2222-2222-2222-222222222222', 's2@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"cccccccc-1111-1111-1111-111111111111"}', false);
select public.create_household('Sync', 'S1') as hid \gset
insert into public.shopping_lists (household_id) values (:'hid') returning id as list \gset
insert into public.shopping_items (list_id, name) values (:'list', 'Mleko') returning id as item \gset

select public.sync_pull(null) as full_pull \gset
select tests.check(jsonb_array_length(:'full_pull'::jsonb -> 'shopping_items') = 1, 'pełna synchronizacja zawiera pozycję listy');
select tests.check(jsonb_array_length(:'full_pull'::jsonb -> 'households') = 1, 'pełna synchronizacja zawiera gospodarstwo');
select tests.check(jsonb_array_length(:'full_pull'::jsonb -> 'ingredients') > 10, 'pełna synchronizacja zawiera katalog');

-- każda instrukcja psql to osobna transakcja, więc now() rośnie
select now() as since \gset
select tests.check(jsonb_array_length(public.sync_pull(:'since') -> 'shopping_items') = 0, 'bez zmian nic nie przychodzi');
update public.shopping_items set checked = true where id = :'item';
select tests.check(jsonb_array_length(public.sync_pull(:'since') -> 'shopping_items') = 1, 'zmieniona pozycja przychodzi');
delete from public.shopping_items where id = :'item';
select tests.check(public.sync_pull(:'since') -> 'deleted' @> jsonb_build_array(jsonb_build_object('table', 'shopping_items', 'key', :'item')), 'usunięcie przychodzi');

select null from set_config('request.jwt.claims', '{"sub":"cccccccc-2222-2222-2222-222222222222"}', false);
select public.create_household('Obcy sync', 'S2') as other \gset
select tests.check(jsonb_array_length(public.sync_pull(null) -> 'shopping_lists') = 0, 'obcy nie dostaje cudzej listy');
select tests.check(jsonb_array_length(public.sync_pull(:'since') -> 'deleted') = 0, 'obcy nie widzi cudzych usunięć');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: ręczny wpis do sync_deletions'
insert into public.sync_deletions (household_id, table_name, row_key) values (:'other', 'x', 'y');
\set ON_ERROR_STOP 1
reset role;
\echo 'sync_test: OK'
