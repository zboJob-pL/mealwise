-- plan_range z identyfikatorami nadanymi w telefonie: plan ułożony offline ma od razu te same id,
-- które potem zapisze serwer (bez duplikatów po synchronizacji). Bez id działa jak wcześniej.
drop function if exists public.plan_range(uuid, date, date, int, jsonb, jsonb);

create or replace function public.plan_range(
  p_household uuid, p_from date, p_to date, p_seed int, p_sessions jsonb, p_entries jsonb, p_plan_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan uuid;
begin
  if not public.is_household_member(p_household) then
    raise exception 'Brak dostępu do gospodarstwa';
  end if;
  if p_to < p_from or p_to - p_from > 13 then
    raise exception 'Plan może mieć od 1 do 14 dni';
  end if;

  delete from public.meal_plan_entries e
  using public.meal_plans p
  where e.plan_id = p.id and p.household_id = p_household
    and e.date between p_from and p_to and not e.locked;

  insert into public.meal_plans (id, household_id, start_date, end_date, seed)
  values (coalesce(p_plan_id, gen_random_uuid()), p_household, p_from, p_to, p_seed)
  on conflict (household_id, start_date)
    do update set end_date = greatest(public.meal_plans.end_date, excluded.end_date), seed = excluded.seed,
                  created_at = now()
  returning id into v_plan;

  insert into public.cooking_sessions (id, plan_id, cook_date)
  select coalesce((x ->> 'id')::uuid, gen_random_uuid()), v_plan, (x ->> 'cook_date')::date
  from jsonb_array_elements(p_sessions) x
  on conflict (plan_id, cook_date) do nothing;

  insert into public.meal_plan_entries (id, plan_id, session_id, date, slot, recipe_id)
  select coalesce((x ->> 'id')::uuid, gen_random_uuid()), v_plan, s.id, (x ->> 'date')::date, x ->> 'slot',
         (x ->> 'recipe_id')::uuid
  from jsonb_array_elements(p_entries) x
  left join public.cooking_sessions s on s.plan_id = v_plan and s.cook_date = (x ->> 'cook_date')::date;

  -- Sprzątanie: puste sesje i puste plany gospodarstwa.
  delete from public.cooking_sessions s
  using public.meal_plans p
  where s.plan_id = p.id and p.household_id = p_household
    and not exists (select 1 from public.meal_plan_entries e where e.session_id = s.id);
  delete from public.meal_plans p
  where p.household_id = p_household and p.id <> v_plan
    and not exists (select 1 from public.meal_plan_entries e where e.plan_id = p.id);

  return v_plan;
end;
$$;

revoke execute on function public.plan_range(uuid, date, date, int, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.plan_range(uuid, date, date, int, jsonb, jsonb, uuid) to authenticated;
