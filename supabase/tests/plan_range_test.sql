-- Plan na dowolny zakres dni.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('99999999-9999-9999-9999-999999999991', 'r1@example.com'),
  ('99999999-9999-9999-9999-999999999992', 'r2@example.com');
set role authenticated;
select null from set_config('request.jwt.claims', '{"sub":"99999999-9999-9999-9999-999999999991"}', false);
select public.create_household('Zakres', 'R1') as hid \gset
insert into public.recipes (household_id, name, prep_minutes) values (:'hid', 'Danie A', 20) returning id as ra \gset
insert into public.recipes (household_id, name, prep_minutes) values (:'hid', 'Danie B', 20) returning id as rb \gset

-- pierwszy plan: poniedziałek-niedziela (stary styl), z jednym zablokowanym dniem
select public.plan_range(:'hid', '2026-12-07', '2026-12-13', 1, '[{"cook_date":"2026-12-07"}]'::jsonb,
  jsonb_build_array(
    jsonb_build_object('date','2026-12-07','slot','obiad','recipe_id', :'ra','cook_date','2026-12-07'),
    jsonb_build_object('date','2026-12-10','slot','obiad','recipe_id', :'ra'),
    jsonb_build_object('date','2026-12-11','slot','obiad','recipe_id', :'ra'),
    jsonb_build_object('date','2026-12-13','slot','obiad','recipe_id', :'ra')
  )) as p1 \gset
update public.meal_plan_entries set locked = true where date = '2026-12-11';

-- drugi plan od czwartku na 3 dni: zastępuje czwartek–sobotę, zablokowany piątek zostaje
select public.plan_range(:'hid', '2026-12-10', '2026-12-12', 2, '[{"cook_date":"2026-12-10"}]'::jsonb,
  jsonb_build_array(
    jsonb_build_object('date','2026-12-10','slot','obiad','recipe_id', :'rb','cook_date','2026-12-10'),
    jsonb_build_object('date','2026-12-12','slot','obiad','recipe_id', :'rb','cook_date','2026-12-10')
  )) as p2 \gset
select tests.check(:'p1' <> :'p2', 'nowy plan od czwartku');
select tests.check((select recipe_id from public.meal_plan_entries where date = '2026-12-10') = :'rb', 'czwartek zastąpiony');
select tests.check((select recipe_id from public.meal_plan_entries where date = '2026-12-11') = :'ra', 'zablokowany piątek został');
select tests.check((select count(*) from public.meal_plan_entries where date = '2026-12-13') = 1, 'niedziela poza zakresem została');
select tests.check((select count(*) from public.meal_plan_entries where date = '2026-12-07') = 1, 'poniedziałek poza zakresem został');
select tests.check((select end_date from public.meal_plans where id = :'p2') = '2026-12-12', 'koniec planu');

-- ponowne ułożenie tego samego startu na 5 dni wydłuża plan
select public.plan_range(:'hid', '2026-12-10', '2026-12-14', 3, '[]'::jsonb, '[]'::jsonb) = :'p2' as same \gset
select tests.check(:'same', 'ten sam plan dla tego samego startu');
select tests.check((select end_date from public.meal_plans where id = :'p2') = '2026-12-14', 'plan wydłużony');
select tests.check((select count(*) from public.meal_plan_entries where date between '2026-12-10' and '2026-12-14') = 1, 'został tylko zablokowany piątek');
select tests.check((select count(*) from public.cooking_sessions s join public.meal_plans p on p.id = s.plan_id where p.household_id = :'hid') = 1, 'puste sesje usunięte');

\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: plan dłuższy niż 14 dni'
select public.plan_range(:'hid', '2026-12-01', '2026-12-20', 1, '[]'::jsonb, '[]'::jsonb);
\set ON_ERROR_STOP 1

select null from set_config('request.jwt.claims', '{"sub":"99999999-9999-9999-9999-999999999992"}', false);
\set ON_ERROR_STOP 0
\echo 'oczekiwany błąd: cudze gospodarstwo'
select public.plan_range(:'hid', '2026-12-10', '2026-12-12', 1, '[]'::jsonb, '[]'::jsonb);
\set ON_ERROR_STOP 1
reset role;
select tests.check((select count(*) from public.meal_plan_entries e join public.meal_plans p on p.id = e.plan_id where p.household_id = :'hid') = 2, 'obcy nic nie zmienił (pon. + zablokowany pt.)');
\echo 'plan_range_test: OK'
