-- Przepisy zapisywane w telefonie bez internetu: save_recipe przyjmuje id nadane w telefonie
-- (przepisu i jego składników), jest bezpieczne przy ponownej wysyłce i nie kasuje składników,
-- które zostały (inaczej telefon dostałby ich usunięcie po synchronizacji).
create or replace function public.save_recipe(p_recipe jsonb, p_ingredients jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := coalesce(nullif(p_recipe ->> 'id', '')::uuid, gen_random_uuid());
  v_household uuid := public.my_household_id();
begin
  if v_household is null then
    raise exception 'Brak gospodarstwa';
  end if;

  if exists (select 1 from public.recipes where id = v_id) then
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
      carbs_per_serving = coalesce((p_recipe ->> 'carbs_per_serving')::numeric, 0),
      total_grams = coalesce((p_recipe ->> 'total_grams')::numeric, total_grams)
    where id = v_id;
    if not found then
      raise exception 'Przepis nie istnieje';
    end if;
  else
    insert into public.recipes (
      id, household_id, name, servings, prep_minutes, steps, notes, photo_path, tags, source_url,
      fits_container, shelf_life_days, meal_types,
      kcal_per_serving, protein_per_serving, fat_per_serving, carbs_per_serving, total_grams
    ) values (
      v_id,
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
      coalesce((p_recipe ->> 'carbs_per_serving')::numeric, 0),
      coalesce((p_recipe ->> 'total_grams')::numeric, 0)
    );
  end if;

  -- składniki, których już nie ma w przepisie
  delete from public.recipe_ingredients ri
  where ri.recipe_id = v_id
    and ri.id not in (
      select (x ->> 'id')::uuid from jsonb_array_elements(p_ingredients) x where nullif(x ->> 'id', '') is not null
    );

  insert into public.recipe_ingredients as ri (id, recipe_id, ingredient_id, amount, unit, note, position, serve_with)
  select coalesce(nullif(x ->> 'id', '')::uuid, gen_random_uuid()), v_id, (x ->> 'ingredient_id')::uuid,
         (x ->> 'amount')::numeric, x ->> 'unit', nullif(x ->> 'note', ''), (ord - 1)::int,
         coalesce((x ->> 'serve_with')::boolean, false)
  from jsonb_array_elements(p_ingredients) with ordinality as t (x, ord)
  on conflict (id) do update set
    ingredient_id = excluded.ingredient_id,
    amount = excluded.amount,
    unit = excluded.unit,
    note = excluded.note,
    position = excluded.position,
    serve_with = excluded.serve_with
  where ri.recipe_id = excluded.recipe_id;

  return v_id;
end;
$$;
revoke execute on function public.save_recipe(jsonb, jsonb) from public, anon;
grant execute on function public.save_recipe(jsonb, jsonb) to authenticated;
