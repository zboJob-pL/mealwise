-- Wspólna lista zakupów (na żywo przez Supabase Realtime).
create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  plan_id uuid references public.meal_plans (id) on delete set null,
  name text not null default 'Zakupy',
  from_date date,
  to_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shopping_lists_household_idx on public.shopping_lists (household_id, created_at desc);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  ingredient_id uuid references public.ingredients (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  quantity text,
  department text not null default 'inne',
  checked boolean not null default false,
  checked_by uuid references auth.users (id) on delete set null,
  manual boolean not null default false,
  created_at timestamptz not null default now()
);
create index shopping_items_list_idx on public.shopping_items (list_id);

alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;

create policy "shopping_lists_all" on public.shopping_lists for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "shopping_items_all" on public.shopping_items for all to authenticated
  using (exists (select 1 from public.shopping_lists l where l.id = list_id and public.is_household_member(l.household_id)))
  with check (exists (select 1 from public.shopping_lists l where l.id = list_id and public.is_household_member(l.household_id)));

-- Realtime: zmiany pozycji trafiają do wszystkich domowników (RLS obowiązuje także tu)
alter table public.shopping_items replica identity full;
alter publication supabase_realtime add table public.shopping_items;

-- Podmiana pozycji z planu z zachowaniem odhaczeń i pozycji ręcznych.
-- p_items: [{ "ingredient_id", "name", "quantity", "department" }]
create or replace function public.sync_shopping_list(p_list uuid, p_from date, p_to date, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.shopping_lists where id = p_list) then
    raise exception 'Lista nie istnieje';
  end if;

  update public.shopping_lists set from_date = p_from, to_date = p_to, updated_at = now() where id = p_list;

  -- usuń pozycje z planu, których już nie ma
  delete from public.shopping_items i
  where i.list_id = p_list and not i.manual
    and not exists (
      select 1 from jsonb_array_elements(p_items) x
      where (x ->> 'ingredient_id')::uuid = i.ingredient_id
    );

  -- zaktualizuj ilości istniejących (odhaczenie zostaje)
  update public.shopping_items i
  set quantity = x ->> 'quantity', name = x ->> 'name', department = x ->> 'department'
  from jsonb_array_elements(p_items) x
  where i.list_id = p_list and not i.manual and i.ingredient_id = (x ->> 'ingredient_id')::uuid;

  -- dodaj nowe
  insert into public.shopping_items (list_id, ingredient_id, name, quantity, department)
  select p_list, (x ->> 'ingredient_id')::uuid, x ->> 'name', x ->> 'quantity', x ->> 'department'
  from jsonb_array_elements(p_items) x
  where not exists (
    select 1 from public.shopping_items i
    where i.list_id = p_list and not i.manual and i.ingredient_id = (x ->> 'ingredient_id')::uuid
  );
end;
$$;

revoke execute on function public.sync_shopping_list(uuid, date, date, jsonb) from public, anon;
grant execute on function public.sync_shopping_list(uuid, date, date, jsonb) to authenticated;
