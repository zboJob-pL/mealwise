-- Plany posiłków: plan na zakres dat, sesje gotowania, wpisy w slotach.
create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  seed int not null default 1,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date < 31)
);
create unique index meal_plans_household_start on public.meal_plans (household_id, start_date);

create table public.cooking_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.meal_plans (id) on delete cascade,
  cook_date date not null,
  unique (plan_id, cook_date)
);

create table public.meal_plan_entries (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.meal_plans (id) on delete cascade,
  session_id uuid references public.cooking_sessions (id) on delete set null,
  date date not null,
  slot text not null check (slot in ('sniadanie', 'obiad', 'kolacja', 'przekaska')),
  recipe_id uuid references public.recipes (id) on delete set null,
  ingredient_id uuid references public.ingredients (id) on delete set null,
  member_id uuid references public.household_members (id) on delete cascade,
  locked boolean not null default false,
  created_at timestamptz not null default now()
);
create index meal_plan_entries_plan_idx on public.meal_plan_entries (plan_id, date);
create index meal_plan_entries_recipe_idx on public.meal_plan_entries (recipe_id);

alter table public.meal_plans enable row level security;
alter table public.cooking_sessions enable row level security;
alter table public.meal_plan_entries enable row level security;

create policy "meal_plans_all" on public.meal_plans for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "cooking_sessions_all" on public.cooking_sessions for all to authenticated
  using (exists (select 1 from public.meal_plans p where p.id = plan_id and public.is_household_member(p.household_id)))
  with check (exists (select 1 from public.meal_plans p where p.id = plan_id and public.is_household_member(p.household_id)));

create policy "meal_plan_entries_all" on public.meal_plan_entries for all to authenticated
  using (exists (select 1 from public.meal_plans p where p.id = plan_id and public.is_household_member(p.household_id)))
  with check (exists (
    select 1 from public.meal_plans p
    where p.id = plan_id and public.is_household_member(p.household_id)
      and (recipe_id is null or exists (select 1 from public.recipes r where r.id = recipe_id and r.household_id = p.household_id))
      and (session_id is null or exists (select 1 from public.cooking_sessions s where s.id = session_id and s.plan_id = p.id))
  ));

-- Zapis wygenerowanego planu w jednej transakcji: zastępuje niezablokowane wpisy od dnia p_from.
-- p_sessions: [{ "cook_date": "2026-12-07" }], p_entries: [{ "date", "slot", "recipe_id", "cook_date" }]
create or replace function public.replace_plan_entries(p_plan uuid, p_from date, p_seed int, p_sessions jsonb, p_entries jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.meal_plans where id = p_plan) then
    raise exception 'Plan nie istnieje';
  end if;

  update public.meal_plans set seed = p_seed where id = p_plan;
  delete from public.meal_plan_entries where plan_id = p_plan and date >= p_from and not locked;

  insert into public.cooking_sessions (plan_id, cook_date)
  select p_plan, (x ->> 'cook_date')::date from jsonb_array_elements(p_sessions) x
  on conflict (plan_id, cook_date) do nothing;

  insert into public.meal_plan_entries (plan_id, session_id, date, slot, recipe_id)
  select p_plan, s.id, (x ->> 'date')::date, x ->> 'slot', (x ->> 'recipe_id')::uuid
  from jsonb_array_elements(p_entries) x
  left join public.cooking_sessions s on s.plan_id = p_plan and s.cook_date = (x ->> 'cook_date')::date;

  delete from public.cooking_sessions s
  where s.plan_id = p_plan
    and not exists (select 1 from public.meal_plan_entries e where e.session_id = s.id);
end;
$$;

revoke execute on function public.replace_plan_entries(uuid, date, int, jsonb, jsonb) from public, anon;
grant execute on function public.replace_plan_entries(uuid, date, int, jsonb, jsonb) to authenticated;
