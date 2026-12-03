-- Ile przekąsek dziennie (między posiłkami) planer może dobrać każdej osobie.
alter table public.households
  add column snacks_per_day smallint not null default 1 check (snacks_per_day between 0 and 3);
