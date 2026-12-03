\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('88888888-8888-8888-8888-888888888888', 'i1@example.com'),
  ('99999999-9999-9999-9999-999999999999', 'i2@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"88888888-8888-8888-8888-888888888888"}', false);
select public.create_household('Import', 'I1') as hid \gset
insert into public.ai_imports (household_id, url) values (:'hid', 'https://example.com/a') returning id as imp \gset
update public.ai_imports set ok = true where id = :'imp';
select tests.check((select ok and created_by = '88888888-8888-8888-8888-888888888888' from public.ai_imports where id = :'imp'), 'import zapisany z autorem');

select null from set_config('request.jwt.claims', '{"sub":"99999999-9999-9999-9999-999999999999"}', false);
select tests.check((select count(*) from public.ai_imports) = 0, 'obcy nie widzi importów');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd RLS: import do cudzego gospodarstwa'
insert into public.ai_imports (household_id, url) values (:'hid', 'https://example.com/hack');
\set ON_ERROR_STOP 1
reset role;
select tests.check((select count(*) from public.ai_imports where household_id = :'hid') = 1, 'obcy nic nie dodał');
\echo 'imports_test: OK'
