-- Testy planów: izolacja i zapis wygenerowanego planu.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('44444444-4444-4444-4444-444444444444', 'p1@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'p2@example.com');

set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', false);
select public.create_household('Plany', 'P1') as hid \gset
insert into public.recipes (household_id, name, prep_minutes) values (:'hid', 'Danie A', 20) returning id as ra \gset
insert into public.recipes (household_id, name, prep_minutes) values (:'hid', 'Danie B', 20) returning id as rb \gset
insert into public.meal_plans (household_id, start_date, end_date) values (:'hid', '2026-12-07', '2026-12-13') returning id as plan \gset

-- wpis z przeszłości i zablokowany wpis zostają
insert into public.meal_plan_entries (plan_id, date, slot, recipe_id) values (:'plan', '2026-12-07', 'kolacja', :'rb');
insert into public.meal_plan_entries (plan_id, date, slot, recipe_id, locked) values (:'plan', '2026-12-09', 'kolacja', :'rb', true);

select public.replace_plan_entries(:'plan', '2026-12-08', 7,
  '[{"cook_date":"2026-12-08"}]'::jsonb,
  jsonb_build_array(
    jsonb_build_object('date','2026-12-08','slot','obiad','recipe_id', :'ra','cook_date','2026-12-08'),
    jsonb_build_object('date','2026-12-09','slot','obiad','recipe_id', :'ra','cook_date','2026-12-08'),
    jsonb_build_object('date','2026-12-08','slot','sniadanie','recipe_id', :'rb')
  )) is null as ok \gset
select tests.check((select count(*) from public.meal_plan_entries where plan_id = :'plan') = 5, 'plan: 5 wpisów');
select tests.check((select count(*) from public.meal_plan_entries where session_id is not null) = 2, 'plan: 2 wpisy z sesji');
select tests.check((select seed from public.meal_plans where id = :'plan') = 7, 'plan: ziarno');

-- ponowne generowanie zastępuje tylko niezablokowane od p_from
select public.replace_plan_entries(:'plan', '2026-12-08', 8, '[]'::jsonb, '[]'::jsonb) is null as ok \gset
select tests.check((select count(*) from public.meal_plan_entries where plan_id = :'plan') = 2, 'plan: zostały przeszłość + zablokowany');
select tests.check((select count(*) from public.cooking_sessions where plan_id = :'plan') = 0, 'plan: puste sesje usunięte');

-- obcy nie widzi planu i nie podepnie cudzego przepisu
select null from set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', false);
select public.create_household('Obcy', 'P2') as hid2 \gset
select tests.check((select count(*) from public.meal_plans) = 0, 'obcy: plany');
select tests.check((select count(*) from public.meal_plan_entries) = 0, 'obcy: wpisy');
insert into public.meal_plans (household_id, start_date, end_date) values (:'hid2', '2026-12-07', '2026-12-13') returning id as plan2 \gset
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd RLS: cudzy przepis w planie'
insert into public.meal_plan_entries (plan_id, date, slot, recipe_id) values (:'plan2', '2026-12-08', 'obiad', :'ra');
\echo 'oczekiwany błąd: plan nie istnieje (cudzy)'
select public.replace_plan_entries(:'plan', '2026-12-08', 1, '[]'::jsonb, '[]'::jsonb);
\set ON_ERROR_STOP 1
reset role;
select tests.check((select count(*) from public.meal_plan_entries where plan_id = :'plan2') = 0, 'cudzy przepis nie trafił do planu');
select tests.check((select count(*) from public.meal_plan_entries where plan_id = :'plan') = 2, 'obcy nie zmienił planu');
\echo 'plans_test: OK'
