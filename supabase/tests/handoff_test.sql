\set ON_ERROR_STOP 1
insert into auth.users (id, email) values ('88888888-8888-8888-8888-888888888888', 'h@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"88888888-8888-8888-8888-888888888888"}', false);
select public.put_auth_handoff('abcdefghijklmnopqrstuvwxyz0123456789', 'refresh-1');
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: tabela niedostępna wprost'
select * from public.auth_handoffs;
\set ON_ERROR_STOP 1
reset role;
set role anon;
select null from set_config('request.jwt.claims', '{}', false);
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: bez sesji nie da się zapisać'
select public.put_auth_handoff('zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz', 'x');
\set ON_ERROR_STOP 1
select tests.check(public.claim_auth_handoff('zly-identyfikator-zly-identyfikator-00') is null, 'zły identyfikator nic nie zwraca');
select tests.check(public.claim_auth_handoff('abcdefghijklmnopqrstuvwxyz0123456789') = 'refresh-1', 'aplikacja odbiera token');
select tests.check(public.claim_auth_handoff('abcdefghijklmnopqrstuvwxyz0123456789') is null, 'token jest jednorazowy');
reset role;
insert into public.auth_handoffs (id, user_id, refresh_token, created_at)
values ('stary-identyfikator-stary-identyfikator', '88888888-8888-8888-8888-888888888888', 'old', now() - interval '11 minutes');
set role anon;
select tests.check(public.claim_auth_handoff('stary-identyfikator-stary-identyfikator') is null, 'przeterminowany token nie działa');
reset role;
\echo 'handoff_test: OK'
