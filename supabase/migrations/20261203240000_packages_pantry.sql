-- Zakupy w całych opakowaniach i produkty, które zwykle są w domu (spiżarnia).

-- Domyślne opakowanie i „zwykle w domu” dla produktu (katalog i produkty gospodarstwa).
alter table public.ingredients
  add column package_g numeric(9, 2) check (package_g is null or package_g > 0),
  add column package_label text check (package_label is null or char_length(package_label) between 1 and 30),
  add column pantry boolean not null default false;

-- Ustawienia gospodarstwa nadpisujące katalog (katalogu nie można edytować z aplikacji).
create table public.household_ingredient_prefs (
  household_id uuid not null references public.households (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  package_g numeric(9, 2) check (package_g is null or package_g > 0),
  package_label text check (package_label is null or char_length(package_label) between 1 and 30),
  pantry boolean,
  updated_at timestamptz not null default now(),
  primary key (household_id, ingredient_id)
);
alter table public.household_ingredient_prefs enable row level security;
create policy "household_ingredient_prefs_all" on public.household_ingredient_prefs for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Pozycje listy: ile trzeba (bez zaokrąglania do opakowań), sekcja „Sprawdź w domu”, „Mam w domu”.
alter table public.shopping_items
  add column need text,
  add column need_g numeric(10, 2),
  add column pantry boolean not null default false,
  add column have boolean not null default false;

-- Domyślne opakowania w katalogu.
with pkg (name, label, grams) as (
  values
  ('Mleko 2%', '1 l', 1000),
  ('Jogurt naturalny', '400 g', 400),
  ('Jogurt grecki', '400 g', 400),
  ('Skyr naturalny', '150 g', 150),
  ('Twaróg półtłusty', '250 g', 250),
  ('Ser żółty', '150 g', 150),
  ('Mozzarella', '125 g', 125),
  ('Feta', '200 g', 200),
  ('Parmezan', '100 g', 100),
  ('Śmietana 18%', '200 g', 200),
  ('Masło', '200 g', 200),
  ('Szynka drobiowa', '100 g', 100),
  ('Boczek', '200 g', 200),
  ('Mięso mielone wołowe', '500 g', 500),
  ('Mięso mielone z indyka', '500 g', 500),
  ('Ryż biały', '1 kg', 1000),
  ('Ryż basmati', '500 g', 500),
  ('Kasza gryczana', '400 g', 400),
  ('Kasza bulgur', '400 g', 400),
  ('Kasza jaglana', '400 g', 400),
  ('Komosa ryżowa', '250 g', 250),
  ('Makaron pszenny', '500 g', 500),
  ('Makaron pełnoziarnisty', '500 g', 500),
  ('Płatki owsiane', '500 g', 500),
  ('Mąka pszenna', '1 kg', 1000),
  ('Soczewica czerwona', '400 g', 400),
  ('Passata pomidorowa', '700 g', 700),
  ('Mleczko kokosowe', '400 ml', 400),
  ('Koncentrat pomidorowy', '200 g', 200),
  ('Oliwa z oliwek', '500 ml', 460),
  ('Olej rzepakowy', '1 l', 920),
  ('Masło orzechowe', '350 g', 350),
  ('Orzechy włoskie', '200 g', 200),
  ('Migdały', '200 g', 200),
  ('Miód', '400 g', 400),
  ('Cukier', '1 kg', 1000),
  ('Sos sojowy', '150 ml', 150),
  ('Musztarda', '180 g', 180),
  ('Majonez', '400 ml', 380),
  ('Odżywka białkowa', '700 g', 700),
  ('Szpinak', '150 g', 150),
  ('Pomidorki koktajlowe', '250 g', 250),
  ('Pieczarki', '500 g', 500),
  ('Borówki', '125 g', 125),
  ('Mieszanka warzyw mrożona', '450 g', 450),
  ('Groszek mrożony', '450 g', 450),
  ('Owoce leśne mrożone', '450 g', 450)
)
update public.ingredients i
set package_label = pkg.label, package_g = pkg.grams
from pkg
where i.household_id is null and i.name = pkg.name;

-- Jajka w opakowaniach po 10 sztuk.
update public.ingredients i
set package_label = '10 szt.', package_g = 10 * c.grams
from public.unit_conversions c
where i.household_id is null and i.name = 'Jajko' and c.ingredient_id = i.id and c.unit = 'szt.';

-- Zwykle w domu: przyprawy, tłuszcze, cukier i podobne.
update public.ingredients
set pantry = true
where household_id is null
  and (department = 'przyprawy' or name in (
    'Oliwa z oliwek', 'Olej rzepakowy', 'Cukier', 'Miód', 'Sos sojowy', 'Musztarda', 'Majonez',
    'Mąka pszenna', 'Bulion warzywny', 'Odżywka białkowa', 'Koncentrat pomidorowy'
  ));

-- Podmiana pozycji z planu z zachowaniem odhaczeń, „mam w domu” i pozycji ręcznych.
-- p_items: [{ "ingredient_id", "name", "quantity", "department", "need", "need_g", "pantry" }]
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

  insert into public.shopping_items (list_id, ingredient_id, name, quantity, department, need, need_g, pantry)
  select p_list, (x ->> 'ingredient_id')::uuid, x ->> 'name', x ->> 'quantity', x ->> 'department',
         x ->> 'need', (x ->> 'need_g')::numeric, coalesce((x ->> 'pantry')::boolean, false)
  from jsonb_array_elements(p_items) x
  where not exists (
    select 1 from public.shopping_items i
    where i.list_id = p_list and not i.manual and i.ingredient_id = (x ->> 'ingredient_id')::uuid
  );
end;
$$;
