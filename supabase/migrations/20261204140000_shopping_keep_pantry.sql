-- „Kupię” w „Sprawdź w domu” przenosi pozycję na listę tylko na tej liście. Odświeżenie listy z planu
-- nie może tego cofać, więc sekcja (pantry) ustawia się tylko przy dodaniu pozycji. Zmiana „zawsze mam w domu”
-- dla produktu i tak od razu przestawia pozycje na liście.
create or replace function public.sync_shopping_list(
  p_list uuid,
  p_from date,
  p_to date,
  p_items jsonb,
  p_scope text default null,
  p_cook_date date default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.shopping_lists where id = p_list) then
    raise exception 'Lista nie istnieje';
  end if;

  update public.shopping_lists
  set from_date = p_from, to_date = p_to, scope = coalesce(p_scope, scope), cook_date = p_cook_date, updated_at = now()
  where id = p_list;

  delete from public.shopping_items i
  where i.list_id = p_list and not i.manual
    and not exists (
      select 1 from jsonb_array_elements(p_items) x
      where (x ->> 'ingredient_id')::uuid = i.ingredient_id
    );

  update public.shopping_items i
  set quantity = x ->> 'quantity', name = x ->> 'name', department = x ->> 'department',
      need = x ->> 'need', need_g = (x ->> 'need_g')::numeric
  from jsonb_array_elements(p_items) x
  where i.list_id = p_list and not i.manual and i.ingredient_id = (x ->> 'ingredient_id')::uuid;

  insert into public.shopping_items (id, list_id, ingredient_id, name, quantity, department, need, need_g, pantry)
  select coalesce((x ->> 'id')::uuid, gen_random_uuid()), p_list, (x ->> 'ingredient_id')::uuid, x ->> 'name',
         x ->> 'quantity', x ->> 'department', x ->> 'need', (x ->> 'need_g')::numeric,
         coalesce((x ->> 'pantry')::boolean, false)
  from jsonb_array_elements(p_items) x
  where not exists (
    select 1 from public.shopping_items i
    where i.list_id = p_list and not i.manual and i.ingredient_id = (x ->> 'ingredient_id')::uuid
  )
  on conflict (id) do nothing;
end;
$$;
