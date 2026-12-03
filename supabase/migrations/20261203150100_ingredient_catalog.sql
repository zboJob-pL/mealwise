-- Globalny katalog podstawowych produktów.
-- Wartości na 100 g produktu surowego, przybliżone na podstawie USDA FoodData Central.
-- Każde gospodarstwo może dodać własne produkty; globalnych nie można edytować z aplikacji.

with data (name, department, default_unit, kcal, protein, fat, carbs, piece_g) as (
  values
  -- warzywa i owoce
  ('Cebula', 'warzywa_owoce', 'szt.', 40, 1.1, 0.1, 9.3, 110),
  ('Czosnek', 'warzywa_owoce', 'ząbek', 149, 6.4, 0.5, 33.1, null),
  ('Marchew', 'warzywa_owoce', 'szt.', 41, 0.9, 0.2, 9.6, 80),
  ('Ziemniaki', 'warzywa_owoce', 'g', 77, 2.0, 0.1, 17.5, 150),
  ('Bataty', 'warzywa_owoce', 'g', 86, 1.6, 0.1, 20.1, 200),
  ('Papryka czerwona', 'warzywa_owoce', 'szt.', 31, 1.0, 0.3, 6.0, 160),
  ('Pomidor', 'warzywa_owoce', 'szt.', 18, 0.9, 0.2, 3.9, 120),
  ('Pomidorki koktajlowe', 'warzywa_owoce', 'g', 18, 0.9, 0.2, 3.9, null),
  ('Ogórek', 'warzywa_owoce', 'szt.', 15, 0.7, 0.1, 3.6, 180),
  ('Cukinia', 'warzywa_owoce', 'szt.', 17, 1.2, 0.3, 3.1, 300),
  ('Bakłażan', 'warzywa_owoce', 'szt.', 25, 1.0, 0.2, 5.9, 350),
  ('Brokuł', 'warzywa_owoce', 'g', 34, 2.8, 0.4, 6.6, 500),
  ('Kalafior', 'warzywa_owoce', 'g', 25, 1.9, 0.3, 5.0, 800),
  ('Szpinak', 'warzywa_owoce', 'g', 23, 2.9, 0.4, 3.6, null),
  ('Sałata', 'warzywa_owoce', 'szt.', 15, 1.4, 0.2, 2.9, 300),
  ('Kapusta biała', 'warzywa_owoce', 'g', 25, 1.3, 0.1, 5.8, null),
  ('Pieczarki', 'warzywa_owoce', 'g', 22, 3.1, 0.3, 3.3, 20),
  ('Por', 'warzywa_owoce', 'szt.', 61, 1.5, 0.3, 14.2, 200),
  ('Seler naciowy', 'warzywa_owoce', 'g', 16, 0.7, 0.2, 3.0, 40),
  ('Fasolka szparagowa', 'warzywa_owoce', 'g', 31, 1.8, 0.2, 7.0, null),
  ('Awokado', 'warzywa_owoce', 'szt.', 160, 2.0, 14.7, 8.5, 170),
  ('Cytryna', 'warzywa_owoce', 'szt.', 29, 1.1, 0.3, 9.3, 100),
  ('Jabłko', 'warzywa_owoce', 'szt.', 52, 0.3, 0.2, 13.8, 180),
  ('Banan', 'warzywa_owoce', 'szt.', 89, 1.1, 0.3, 22.8, 120),
  ('Borówki', 'warzywa_owoce', 'g', 57, 0.7, 0.3, 14.5, null),
  ('Natka pietruszki', 'warzywa_owoce', 'g', 36, 3.0, 0.8, 6.3, null),
  ('Koperek', 'warzywa_owoce', 'g', 43, 3.5, 1.1, 7.0, null),
  ('Imbir', 'warzywa_owoce', 'g', 80, 1.8, 0.8, 17.8, null),
  -- pieczywo
  ('Chleb pszenny', 'pieczywo', 'kromka', 265, 9.0, 3.2, 49.0, null),
  ('Chleb żytni razowy', 'pieczywo', 'kromka', 259, 8.5, 3.3, 48.3, null),
  ('Bułka grahamka', 'pieczywo', 'szt.', 250, 9.5, 3.5, 45.0, 70),
  ('Tortilla pszenna', 'pieczywo', 'szt.', 310, 8.2, 8.0, 51.0, 60),
  -- mięso i ryby
  ('Pierś z kurczaka', 'mieso_ryby', 'g', 120, 22.5, 2.6, 0, null),
  ('Udka z kurczaka bez kości', 'mieso_ryby', 'g', 143, 17.6, 8.1, 0, null),
  ('Filet z indyka', 'mieso_ryby', 'g', 114, 23.7, 1.5, 0, null),
  ('Mięso mielone wołowe', 'mieso_ryby', 'g', 254, 17.2, 20.0, 0, null),
  ('Mięso mielone z indyka', 'mieso_ryby', 'g', 150, 19.7, 7.7, 0, null),
  ('Schab', 'mieso_ryby', 'g', 143, 21.0, 6.5, 0, null),
  ('Łosoś', 'mieso_ryby', 'g', 208, 20.4, 13.4, 0, null),
  ('Dorsz', 'mieso_ryby', 'g', 82, 17.8, 0.7, 0, null),
  ('Tuńczyk w sosie własnym', 'mieso_ryby', 'puszka', 116, 25.5, 0.8, 0, null),
  ('Krewetki', 'mieso_ryby', 'g', 85, 20.1, 0.5, 0, null),
  ('Szynka drobiowa', 'mieso_ryby', 'plaster', 105, 17.0, 3.0, 2.0, null),
  ('Boczek', 'mieso_ryby', 'g', 417, 13.0, 40.0, 1.3, null),
  -- nabiał i jajka
  ('Jajko', 'nabial', 'szt.', 143, 12.6, 9.5, 0.7, 60),
  ('Mleko 2%', 'nabial', 'ml', 50, 3.3, 2.0, 4.8, null),
  ('Jogurt naturalny', 'nabial', 'g', 61, 3.5, 3.3, 4.7, null),
  ('Jogurt grecki', 'nabial', 'g', 97, 9.0, 5.0, 3.9, null),
  ('Skyr naturalny', 'nabial', 'g', 63, 11.0, 0.2, 4.0, 150),
  ('Jogurt proteinowy', 'nabial', 'szt.', 65, 10.0, 0.5, 5.0, 200),
  ('Twaróg półtłusty', 'nabial', 'g', 133, 18.0, 4.7, 3.7, null),
  ('Serek wiejski', 'nabial', 'szt.', 98, 11.0, 4.5, 3.4, 200),
  ('Ser żółty', 'nabial', 'plaster', 356, 25.0, 27.0, 2.2, null),
  ('Mozzarella', 'nabial', 'g', 254, 18.0, 19.0, 2.0, 125),
  ('Feta', 'nabial', 'g', 264, 14.2, 21.3, 4.1, null),
  ('Parmezan', 'nabial', 'g', 392, 35.8, 25.8, 3.2, null),
  ('Śmietana 18%', 'nabial', 'g', 184, 2.5, 18.0, 3.6, null),
  ('Masło', 'nabial', 'g', 717, 0.9, 81.1, 0.1, null),
  -- suche produkty
  ('Ryż biały', 'suche', 'g', 360, 6.6, 0.6, 79.3, null),
  ('Ryż basmati', 'suche', 'g', 356, 8.1, 0.6, 78.0, null),
  ('Kasza gryczana', 'suche', 'g', 343, 13.3, 3.4, 71.5, null),
  ('Kasza bulgur', 'suche', 'g', 342, 12.3, 1.3, 75.9, null),
  ('Kasza jaglana', 'suche', 'g', 378, 11.0, 4.2, 72.9, null),
  ('Komosa ryżowa', 'suche', 'g', 368, 14.1, 6.1, 64.2, null),
  ('Makaron pszenny', 'suche', 'g', 371, 13.0, 1.5, 74.7, null),
  ('Makaron pełnoziarnisty', 'suche', 'g', 352, 13.9, 2.5, 72.0, null),
  ('Płatki owsiane', 'suche', 'g', 379, 13.2, 6.5, 67.7, null),
  ('Mąka pszenna', 'suche', 'g', 364, 10.3, 1.0, 76.3, null),
  ('Soczewica czerwona', 'suche', 'g', 358, 24.0, 2.2, 60.0, null),
  ('Ciecierzyca z puszki', 'suche', 'puszka', 139, 7.0, 2.8, 22.5, null),
  ('Fasola czerwona z puszki', 'suche', 'puszka', 110, 7.5, 0.5, 19.8, null),
  ('Pomidory krojone z puszki', 'suche', 'puszka', 21, 1.0, 0.2, 3.5, null),
  ('Passata pomidorowa', 'suche', 'g', 32, 1.4, 0.2, 6.0, null),
  ('Koncentrat pomidorowy', 'suche', 'łyżka', 82, 4.3, 0.5, 18.9, null),
  ('Mleczko kokosowe', 'suche', 'ml', 197, 2.0, 21.0, 2.8, null),
  ('Kukurydza z puszki', 'suche', 'puszka', 81, 2.6, 1.2, 15.0, null),
  ('Oliwa z oliwek', 'suche', 'łyżka', 884, 0, 100, 0, null),
  ('Olej rzepakowy', 'suche', 'łyżka', 884, 0, 100, 0, null),
  ('Masło orzechowe', 'suche', 'łyżka', 588, 25.0, 50.0, 20.0, null),
  ('Orzechy włoskie', 'suche', 'g', 654, 15.2, 65.2, 13.7, null),
  ('Migdały', 'suche', 'g', 579, 21.2, 49.9, 21.6, null),
  ('Miód', 'suche', 'łyżeczka', 304, 0.3, 0, 82.4, null),
  ('Cukier', 'suche', 'łyżeczka', 387, 0, 0, 100, null),
  ('Sos sojowy', 'suche', 'łyżka', 53, 8.1, 0.6, 4.9, null),
  ('Musztarda', 'suche', 'łyżeczka', 66, 4.4, 4.0, 5.3, null),
  ('Majonez', 'suche', 'łyżka', 680, 1.0, 75.0, 0.6, null),
  ('Bulion warzywny', 'suche', 'ml', 5, 0.2, 0.1, 0.9, null),
  ('Odżywka białkowa', 'suche', 'g', 380, 75.0, 5.0, 8.0, null),
  -- przyprawy
  ('Sól', 'przyprawy', 'łyżeczka', 0, 0, 0, 0, null),
  ('Pieprz czarny', 'przyprawy', 'łyżeczka', 251, 10.4, 3.3, 64.0, null),
  ('Papryka słodka mielona', 'przyprawy', 'łyżeczka', 282, 14.1, 12.9, 54.0, null),
  ('Papryka wędzona', 'przyprawy', 'łyżeczka', 282, 14.1, 12.9, 54.0, null),
  ('Kumin', 'przyprawy', 'łyżeczka', 375, 17.8, 22.3, 44.2, null),
  ('Curry', 'przyprawy', 'łyżeczka', 325, 14.3, 14.0, 55.8, null),
  ('Oregano suszone', 'przyprawy', 'łyżeczka', 265, 9.0, 4.3, 68.9, null),
  ('Bazylia suszona', 'przyprawy', 'łyżeczka', 233, 23.0, 4.1, 47.8, null),
  ('Zioła prowansalskie', 'przyprawy', 'łyżeczka', 260, 9.0, 6.0, 60.0, null),
  ('Cynamon', 'przyprawy', 'łyżeczka', 247, 4.0, 1.2, 80.6, null),
  ('Chili w płatkach', 'przyprawy', 'łyżeczka', 318, 12.0, 17.3, 56.6, null),
  -- mrożonki
  ('Mieszanka warzyw mrożona', 'mrozonki', 'g', 65, 3.3, 0.5, 13.0, null),
  ('Groszek mrożony', 'mrozonki', 'g', 77, 5.2, 0.4, 13.6, null),
  ('Owoce leśne mrożone', 'mrozonki', 'g', 50, 0.8, 0.3, 12.0, null)
),
inserted as (
  insert into public.ingredients (name, department, default_unit, kcal, protein, fat, carbs, nutrition_source)
  select name, department, default_unit, kcal, protein, fat, carbs, 'katalog' from data
  on conflict do nothing
  returning id, name
)
insert into public.unit_conversions (ingredient_id, unit, grams)
select i.id, 'szt.', d.piece_g
from inserted i join data d on d.name = i.name
where d.piece_g is not null
on conflict do nothing;

-- Jednostki specyficzne dla produktu
insert into public.unit_conversions (ingredient_id, unit, grams)
select i.id, c.unit, c.grams
from (values
  ('Czosnek', 'ząbek', 5),
  ('Chleb pszenny', 'kromka', 35),
  ('Chleb żytni razowy', 'kromka', 40),
  ('Szynka drobiowa', 'plaster', 15),
  ('Ser żółty', 'plaster', 20),
  ('Tuńczyk w sosie własnym', 'puszka', 120),
  ('Ciecierzyca z puszki', 'puszka', 240),
  ('Fasola czerwona z puszki', 'puszka', 240),
  ('Kukurydza z puszki', 'puszka', 285),
  ('Pomidory krojone z puszki', 'puszka', 400),
  ('Oliwa z oliwek', 'łyżka', 13),
  ('Olej rzepakowy', 'łyżka', 13),
  ('Masło orzechowe', 'łyżka', 16),
  ('Miód', 'łyżeczka', 8),
  ('Majonez', 'łyżka', 14),
  ('Mąka pszenna', 'szklanka', 140),
  ('Płatki owsiane', 'szklanka', 90),
  ('Ryż biały', 'szklanka', 200),
  ('Cukier', 'łyżeczka', 4)
) as c (name, unit, grams)
join public.ingredients i on i.name = c.name and i.household_id is null
on conflict do nothing;
