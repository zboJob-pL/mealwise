-- Lista zakupów układana w telefonie (także bez zasięgu) i odświeżana sama po zmianie planu.
-- Lista pamięta, z czego powstała: cały plan albo najbliższe gotowanie (dzień gotowania).
alter table public.shopping_lists
  add column scope text check (scope in ('plan', 'session')),
  add column cook_date date;

-- Jak wcześniej (odhaczenia, „mam w domu” i pozycje ręczne zostają), a do tego:
-- id pozycji z telefonu (x ->> 'id'), żeby telefon i serwer miały te same wiersze,
-- oraz zakres listy (p_scope, p_cook_date) do samodzielnego odświeżania.
drop function if exists public.sync_shopping_list(uuid, date, date, jsonb);

create function public.sync_shopping_list(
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
      need = x ->> 'need', need_g = (x ->> 'need_g')::numeric, pantry = coalesce((x ->> 'pantry')::boolean, false)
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

revoke execute on function public.sync_shopping_list(uuid, date, date, jsonb, text, date) from public, anon;
grant execute on function public.sync_shopping_list(uuid, date, date, jsonb, text, date) to authenticated;
