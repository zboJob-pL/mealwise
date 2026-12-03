-- plan_range z identyfikatorami z telefonu (plan ułożony offline), także ponowna wysyłka.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values ('dddddddd-1111-1111-1111-111111111111', 'i1@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"dddddddd-1111-1111-1111-111111111111"}', false);
select public.create_household('Id', 'I1') as hid \gset
insert into public.recipes (household_id, name, prep_minutes) values (:'hid', 'Danie', 20) returning id as ra \gset

\set args '''2026-12-10'', ''2026-12-11'', 1, ''[{"id":"dddddddd-0000-0000-0000-00000000000a","cook_date":"2026-12-10"}]''::jsonb'
select public.plan_range(:'hid', :args,
  jsonb_build_array(
    jsonb_build_object('id','dddddddd-0000-0000-0000-000000000001','date','2026-12-10','slot','obiad','recipe_id', :'ra','cook_date','2026-12-10'),
    jsonb_build_object('id','dddddddd-0000-0000-0000-000000000002','date','2026-12-11','slot','obiad','recipe_id', :'ra','cook_date','2026-12-10')),
  'dddddddd-0000-0000-0000-0000000000ff') as p1 \gset
select tests.check(:'p1' = 'dddddddd-0000-0000-0000-0000000000ff', 'plan ma id z telefonu');
select tests.check((select session_id from public.meal_plan_entries where id = 'dddddddd-0000-0000-0000-000000000002') = 'dddddddd-0000-0000-0000-00000000000a', 'wpis i sesja mają id z telefonu');

-- ponowna wysyłka tej samej operacji (np. po zerwanym połączeniu) nie psuje planu
select public.plan_range(:'hid', :args,
  jsonb_build_array(
    jsonb_build_object('id','dddddddd-0000-0000-0000-000000000001','date','2026-12-10','slot','obiad','recipe_id', :'ra','cook_date','2026-12-10'),
    jsonb_build_object('id','dddddddd-0000-0000-0000-000000000002','date','2026-12-11','slot','obiad','recipe_id', :'ra','cook_date','2026-12-10')),
  'dddddddd-0000-0000-0000-0000000000ff') as p2 \gset
select tests.check((select count(*) from public.meal_plan_entries) = 2, 'ponowna wysyłka: nadal 2 wpisy');
select tests.check((select count(*) from public.cooking_sessions) = 1, 'ponowna wysyłka: jedna sesja');
reset role;
\echo 'plan_ids_test: OK'
