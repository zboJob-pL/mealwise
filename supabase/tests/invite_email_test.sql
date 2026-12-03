-- Testy: dołączenie po e-mailu z zaproszenia (bez linku).
\set ON_ERROR_STOP 1

insert into auth.users (id, email, raw_user_meta_data) values
  ('eeeeeeee-1111-1111-1111-111111111111', 'gospodarz@example.com', '{"full_name":"Gospodarz"}'),
  ('eeeeeeee-2222-2222-2222-222222222222', 'Ola@Example.com', '{"full_name":"Ola"}'),
  ('eeeeeeee-3333-3333-3333-333333333333', 'nikt@example.com', '{}');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('eeeeeeee-4444-4444-4444-444444444444', 'ola@example.com', null, '{}');

set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"eeeeeeee-1111-1111-1111-111111111111"}', false);
select public.create_household('Dom Oli', 'Gospodarz') as hid \gset
insert into public.invites (household_id, email) values (:'hid', ' ola@example.com ');

-- osoba bez zaproszenia nie dołącza
select null from set_config('request.jwt.claims', '{"sub":"eeeeeeee-3333-3333-3333-333333333333"}', false);
do $$ begin
  assert public.join_invited_household() is null, 'bez zaproszenia: null';
  assert not exists (select 1 from public.household_members where user_id = auth.uid()), 'nie dołączył';
end $$;

-- konto z tym samym, ale niepotwierdzonym adresem nie dołącza
select null from set_config('request.jwt.claims', '{"sub":"eeeeeeee-4444-4444-4444-444444444444"}', false);
do $$ begin
  assert public.join_invited_household() is null, 'niepotwierdzony e-mail: null';
  assert not exists (select 1 from public.household_members where user_id = auth.uid()), 'niepotwierdzony nie dołączył';
end $$;

-- Ola (inna wielkość liter w e-mailu) dołącza sama
select null from set_config('request.jwt.claims', '{"sub":"eeeeeeee-2222-2222-2222-222222222222"}', false);
select public.join_invited_household() = :'hid' as joined \gset
do $$ begin
  assert (select display_name from public.household_members where user_id = auth.uid()) = 'Ola', 'imię z profilu';
  assert (select role from public.household_members where user_id = auth.uid()) = 'member', 'rola domownika';
  assert public.join_invited_household() is null, 'drugi raz: już należy';
end $$;
\if :joined
\else
  select 1/0;
\endif

reset role;
do $$ begin
  assert (select accepted_by from public.invites where lower(btrim(email)) = 'ola@example.com')
    = 'eeeeeeee-2222-2222-2222-222222222222', 'zaproszenie zużyte';
end $$;
