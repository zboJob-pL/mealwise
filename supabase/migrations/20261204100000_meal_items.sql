-- Posiłek jako lista rzeczy: danie z planu + dowolne produkty i przepisy dopisane ręcznie (np. serek wiejski
-- do śniadania), dodatki do wyboru w przepisie (naleśniki z twarogiem albo dżemem), przekąski zapisane w planie
-- (można je wymienić, zmienić ilość albo usunąć) i własne gotowe jedzenie w katalogu (baton, jogurt ze sklepu).

-- Produkt nadaje się na przekąskę: zwykła porcja w jednostce produktu (np. 150 g skyru, 1 szt. batona).
alter table public.ingredients
  add column snack_amount numeric(9, 2) check (snack_amount is null or (snack_amount > 0 and snack_amount <= 100000));

update public.ingredients set snack_amount = 150
  where household_id is null and name in ('Skyr naturalny', 'Twaróg półtłusty');
update public.ingredients set snack_amount = 1
  where household_id is null and name in ('Jogurt proteinowy', 'Serek wiejski');

-- To samo ustawienie dla gospodarstwa (także dla produktów z katalogu globalnego): 0 = nie proponuj jako przekąski.
alter table public.household_ingredient_prefs
  add column snack_amount numeric(9, 2) check (snack_amount is null or (snack_amount >= 0 and snack_amount <= 100000));

-- Dodatek do wyboru w przepisie (np. twaróg ALBO dżem do naleśników). Pierwszy wg kolejności jest domyślny.
-- Nie wlicza się do wartości porcji przepisu; liczony osobno, wg wyboru w planie.
alter table public.recipe_ingredients add column serve_with boolean not null default false;

-- Wybrany dodatek w posiłku z planu (puste = domyślny z przepisu).
alter table public.meal_plan_entries
  add column side_ingredient_id uuid references public.ingredients (id) on delete set null;

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  date date not null,
  -- 'przekaska' = przekąska między posiłkami, pozostałe = dodatek do konkretnego posiłku
  slot text not null check (slot in ('sniadanie', 'obiad', 'kolacja', 'przekaska')),
  -- kolejność; dla przekąsek: po którym posiłku (0 = po śniadaniu, 1 = po obiedzie, 2 = po kolacji)
  position smallint not null default 0 check (position between 0 and 50),
  -- puste = dla każdego domownika
  member_id uuid references public.household_members (id) on delete cascade,
  ingredient_id uuid references public.ingredients (id) on delete cascade,
  recipe_id uuid references public.recipes (id) on delete cascade,
  -- produkt: ilość w jednostce `unit`; przepis: liczba porcji (unit = 'porcja')
  amount numeric(9, 2) not null check (amount > 0 and amount <= 100000),
  unit text not null check (char_length(unit) between 1 and 20),
  -- dobrane automatycznie przy układaniu planu (nowy plan je podmienia; dopisane ręcznie zostają)
  auto boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((ingredient_id is null) <> (recipe_id is null))
);
create index meal_items_household_date on public.meal_items (household_id, date);
create index meal_items_updated_at_idx on public.meal_items (updated_at);
create index meal_items_member_idx on public.meal_items (member_id);
create index meal_items_ingredient_idx on public.meal_items (ingredient_id);
create index meal_items_recipe_idx on public.meal_items (recipe_id);

alter table public.meal_items enable row level security;
create policy "meal_items_all" on public.meal_items for all to authenticated
  using (public.is_household_member(household_id))
  with check (
    public.is_household_member(household_id)
    and (member_id is null or exists (
      select 1 from public.household_members m where m.id = member_id and m.household_id = meal_items.household_id))
    and (recipe_id is null or exists (
      select 1 from public.recipes r where r.id = recipe_id and r.household_id = meal_items.household_id))
    and (ingredient_id is null or exists (
      select 1 from public.ingredients i where i.id = ingredient_id
        and (i.household_id is null or i.household_id = meal_items.household_id)))
  );
grant select, insert, update, delete on public.meal_items to authenticated;

create trigger sync_touch before update on public.meal_items
  for each row execute function public.touch_updated_at();
create trigger sync_delete after delete on public.meal_items
  for each row execute function public.record_deletion();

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
    when 'household_members', 'recipes', 'meal_plans', 'shopping_lists', 'ingredients', 'meal_items' then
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
    'household_ingredient_prefs', 'meal_items'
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

-- Zapis przepisu ze składnikami w jednej transakcji (z dodatkami do wyboru).
create or replace function public.save_recipe(p_recipe jsonb, p_ingredients jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_recipe ->> 'id', '')::uuid;
  v_household uuid := public.my_household_id();
begin
  if v_household is null then
    raise exception 'Brak gospodarstwa';
  end if;

  if v_id is null then
    insert into public.recipes (
      household_id, name, servings, prep_minutes, steps, notes, photo_path, tags, source_url,
      fits_container, shelf_life_days, meal_types,
      kcal_per_serving, protein_per_serving, fat_per_serving, carbs_per_serving
    ) values (
      v_household,
      p_recipe ->> 'name',
      (p_recipe ->> 'servings')::int,
      (p_recipe ->> 'prep_minutes')::int,
      coalesce(array(select jsonb_array_elements_text(p_recipe -> 'steps')), '{}'),
      nullif(p_recipe ->> 'notes', ''),
      nullif(p_recipe ->> 'photo_path', ''),
      coalesce(array(select jsonb_array_elements_text(p_recipe -> 'tags')), '{}'),
      nullif(p_recipe ->> 'source_url', ''),
      coalesce((p_recipe ->> 'fits_container')::boolean, false),
      (p_recipe ->> 'shelf_life_days')::int,
      coalesce(array(select jsonb_array_elements_text(p_recipe -> 'meal_types')), '{obiad}'),
      coalesce((p_recipe ->> 'kcal_per_serving')::numeric, 0),
      coalesce((p_recipe ->> 'protein_per_serving')::numeric, 0),
      coalesce((p_recipe ->> 'fat_per_serving')::numeric, 0),
      coalesce((p_recipe ->> 'carbs_per_serving')::numeric, 0)
    )
    returning id into v_id;
  else
    update public.recipes set
      name = p_recipe ->> 'name',
      servings = (p_recipe ->> 'servings')::int,
      prep_minutes = (p_recipe ->> 'prep_minutes')::int,
      steps = coalesce(array(select jsonb_array_elements_text(p_recipe -> 'steps')), '{}'),
      notes = nullif(p_recipe ->> 'notes', ''),
      photo_path = nullif(p_recipe ->> 'photo_path', ''),
      tags = coalesce(array(select jsonb_array_elements_text(p_recipe -> 'tags')), '{}'),
      source_url = nullif(p_recipe ->> 'source_url', ''),
      fits_container = coalesce((p_recipe ->> 'fits_container')::boolean, false),
      shelf_life_days = (p_recipe ->> 'shelf_life_days')::int,
      meal_types = coalesce(array(select jsonb_array_elements_text(p_recipe -> 'meal_types')), '{obiad}'),
      kcal_per_serving = coalesce((p_recipe ->> 'kcal_per_serving')::numeric, 0),
      protein_per_serving = coalesce((p_recipe ->> 'protein_per_serving')::numeric, 0),
      fat_per_serving = coalesce((p_recipe ->> 'fat_per_serving')::numeric, 0),
      carbs_per_serving = coalesce((p_recipe ->> 'carbs_per_serving')::numeric, 0)
    where id = v_id;
    if not found then
      raise exception 'Przepis nie istnieje';
    end if;
    delete from public.recipe_ingredients where recipe_id = v_id;
  end if;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, amount, unit, note, position, serve_with)
  select v_id, (x ->> 'ingredient_id')::uuid, (x ->> 'amount')::numeric, x ->> 'unit',
         nullif(x ->> 'note', ''), (ord - 1)::int, coalesce((x ->> 'serve_with')::boolean, false)
  from jsonb_array_elements(p_ingredients) with ordinality as t (x, ord);

  return v_id;
end;
$$;

revoke execute on function public.save_recipe(jsonb, jsonb) from public, anon;
grant execute on function public.save_recipe(jsonb, jsonb) to authenticated;
