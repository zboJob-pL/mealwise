-- Rejestr importów przepisów przez AI (limit miesięczny na gospodarstwo).
create table public.ai_imports (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  url text not null,
  ok boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index ai_imports_household_idx on public.ai_imports (household_id, created_at desc);
alter table public.ai_imports enable row level security;

create policy "ai_imports_select" on public.ai_imports for select to authenticated
  using (public.is_household_member(household_id));
create policy "ai_imports_insert" on public.ai_imports for insert to authenticated
  with check (public.is_household_member(household_id));
create policy "ai_imports_update" on public.ai_imports for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
