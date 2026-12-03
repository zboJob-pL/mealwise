-- Porcje na osobę: każdy może zjeść inną liczbę porcji dania (np. 1, 1,5 albo 2).
-- Domyślna liczba porcji w profilu domownika, a przy konkretnym daniu w planie można ją zmienić.

alter table public.household_members
  add column default_servings numeric(3, 1) not null default 1
    check (default_servings >= 0.5 and default_servings <= 4);

-- {"<member_id>": 1.5, ...}; brak osoby = jej domyślna liczba porcji, 0 = nie je tego posiłku
alter table public.meal_plan_entries
  add column servings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(servings) = 'object');
