-- Profile żywieniowe domowników i waga porcji przepisów.
alter table public.household_members
  add column sex text check (sex in ('k', 'm')),
  add column birth_year int check (birth_year between 1900 and 2100),
  add column height_cm int check (height_cm between 50 and 250),
  add column weight_kg numeric(5, 1) check (weight_kg between 10 and 400),
  add column activity numeric(3, 2) not null default 1.4 check (activity between 1.1 and 2.2),
  add column training_from date,
  add column training_to date,
  add column kcal_override int check (kcal_override between 800 and 6000),
  add column protein_override int check (protein_override between 10 and 400),
  add column fat_override int check (fat_override between 10 and 300),
  add column carbs_override int check (carbs_override between 10 and 900);

-- Łączna masa przepisu w gramach (do przeliczania porcji na gramy)
alter table public.recipes add column total_grams numeric(8, 1) not null default 0;
