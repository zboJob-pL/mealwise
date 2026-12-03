-- Synchronizacja z lokalną bazą w telefonie (tryb offline).
-- Każda synchronizowana tabela ma updated_at (ustawiane przy każdej zmianie), usunięcia trafiają do
-- sync_deletions. Telefon pobiera zmiany od ostatniej synchronizacji jednym wywołaniem sync_pull.

do $$
declare
  t text;
begin
  foreach t in array array[
    'households', 'household_members', 'ingredients', 'unit_conversions', 'recipes', 'recipe_ingredients',
    'recipe_ratings', 'meal_plans', 'cooking_sessions', 'meal_plan_entries', 'shopping_lists', 'shopping_items',
    'household_ingredient_prefs'
  ] loop
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t || '_updated_at_idx', t);
    execute format('drop trigger if exists sync_touch on public.%I', t);
    execute format(
      'create trigger sync_touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end;
$$;

-- recipes miało już własny wyzwalacz updated_at
drop trigger if exists recipes_touch on public.recipes;

create table public.sync_deletions (
  id bigint generated always as identity primary key,
  -- null = katalog globalny (widoczny dla wszystkich)
  household_id uuid references public.households (id) on delete cascade,
  table_name text not null,
  -- id wiersza; dla kluczy złożonych części połączone znakiem |
  row_key text not null,
  deleted_at timestamptz not null default now()
);
create index sync_deletions_deleted_at_idx on public.sync_deletions (deleted_at);

alter table public.sync_deletions enable row level security;
create policy "sync_deletions_select" on public.sync_deletions for select to authenticated
  using (household_id is null or public.is_household_member(household_id));
revoke insert, update, delete on public.sync_deletions from authenticated;

create or replace function public.record_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j jsonb := to_jsonb(old);
  v_household uuid;
  v_key text := j ->> 'id';
begin
  case tg_table_name
    when 'household_members', 'recipes', 'meal_plans', 'shopping_lists', 'ingredients' then
      v_household := (j ->> 'household_id')::uuid;
    when 'household_ingredient_prefs' then
      v_household := (j ->> 'household_id')::uuid;
      v_key := concat_ws('|', j ->> 'household_id', j ->> 'ingredient_id');
    when 'unit_conversions' then
      v_key := concat_ws('|', j ->> 'ingredient_id', j ->> 'unit');
      select i.household_id into v_household from public.ingredients i where i.id = (j ->> 'ingredient_id')::uuid;
      -- produkt usunięty w tej samej operacji: telefon usunie przeliczniki razem z nim
      if not found then return old; end if;
    when 'recipe_ingredients', 'recipe_ratings' then
      if tg_table_name = 'recipe_ratings' then v_key := concat_ws('|', j ->> 'recipe_id', j ->> 'member_id'); end if;
      select r.household_id into v_household from public.recipes r where r.id = (j ->> 'recipe_id')::uuid;
      if not found then return old; end if;
    when 'cooking_sessions', 'meal_plan_entries' then
      select p.household_id into v_household from public.meal_plans p where p.id = (j ->> 'plan_id')::uuid;
      if not found then return old; end if;
    when 'shopping_items' then
      select l.household_id into v_household from public.shopping_lists l where l.id = (j ->> 'list_id')::uuid;
      if not found then return old; end if;
    else
      return old;
  end case;

  -- produkt gospodarstwa usunięty razem z gospodarstwem: nie ma komu przekazać
  if v_household is null and tg_table_name not in ('ingredients', 'unit_conversions') then return old; end if;
  if v_household is not null and not exists (select 1 from public.households h where h.id = v_household) then
    return old;
  end if;

  insert into public.sync_deletions (household_id, table_name, row_key) values (v_household, tg_table_name, v_key);
  return old;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'household_members', 'ingredients', 'unit_conversions', 'recipes', 'recipe_ingredients', 'recipe_ratings',
    'meal_plans', 'cooking_sessions', 'meal_plan_entries', 'shopping_lists', 'shopping_items',
    'household_ingredient_prefs'
  ] loop
    execute format('drop trigger if exists sync_delete on public.%I', t);
    execute format(
      'create trigger sync_delete after delete on public.%I for each row execute function public.record_deletion()', t);
  end loop;
end;
$$;

-- Zmiany od p_since (null = wszystko). security invoker: RLS ogranicza wynik do gospodarstwa użytkownika.
-- Telefon zapisuje server_time i przy następnym wywołaniu podaje go z zapasem (np. 30 s wcześniej),
-- bo zapis z dłuższej transakcji może mieć updated_at sprzed tej chwili.
create or replace function public.sync_pull(p_since timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb := jsonb_build_object('server_time', now());
  t text;
  v_rows jsonb;
begin
  foreach t in array array[
    'households', 'household_members', 'ingredients', 'unit_conversions', 'recipes', 'recipe_ingredients',
    'recipe_ratings', 'meal_plans', 'cooking_sessions', 'meal_plan_entries', 'shopping_lists', 'shopping_items',
    'household_ingredient_prefs'
  ] loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where $1 is null or x.updated_at > $1', t)
      into v_rows using p_since;
    v_result := v_result || jsonb_build_object(t, v_rows);
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('table', d.table_name, 'key', d.row_key)), '[]'::jsonb)
    into v_rows
    from public.sync_deletions d
    where p_since is not null and d.deleted_at > p_since;
  return v_result || jsonb_build_object('deleted', v_rows);
end;
$$;

revoke execute on function public.sync_pull(timestamptz) from public, anon;
grant execute on function public.sync_pull(timestamptz) to authenticated;
revoke execute on function public.record_deletion() from public, anon, authenticated;
