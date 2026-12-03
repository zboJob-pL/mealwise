-- Produkty usunięte z listy („Usuń odhaczone”, czyli już kupione) nie wracają przy samoczynnym odświeżaniu
-- listy z planu. removed: tablica ingredient_id; „Na cały plan” / „Na gotowanie” układa listę od nowa i ją czyści.
alter table public.shopping_lists
  add column removed jsonb not null default '[]'::jsonb check (jsonb_typeof(removed) = 'array');
