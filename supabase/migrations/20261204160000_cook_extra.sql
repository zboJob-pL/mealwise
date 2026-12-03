-- „Ugotuj więcej”: dodatkowe porcje dania w dniu gotowania (na zapas, dla gości).
-- extra: { "<recipe_id>": liczba porcji }. Liczą się do listy zakupów i ilości do ugotowania, nie do kcal domowników.
alter table public.cooking_sessions
  add column extra jsonb not null default '{}'::jsonb check (jsonb_typeof(extra) = 'object');
