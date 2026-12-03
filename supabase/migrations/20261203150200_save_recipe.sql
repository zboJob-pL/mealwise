-- Zapis przepisu ze składnikami w jednej transakcji.
-- security invoker: obowiązują zwykłe reguły RLS zalogowanego użytkownika.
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

  insert into public.recipe_ingredients (recipe_id, ingredient_id, amount, unit, note, position)
  select v_id, (x ->> 'ingredient_id')::uuid, (x ->> 'amount')::numeric, x ->> 'unit',
         nullif(x ->> 'note', ''), (ord - 1)::int
  from jsonb_array_elements(p_ingredients) with ordinality as t (x, ord);

  return v_id;
end;
$$;

revoke execute on function public.save_recipe(jsonb, jsonb) from public, anon;
grant execute on function public.save_recipe(jsonb, jsonb) to authenticated;
