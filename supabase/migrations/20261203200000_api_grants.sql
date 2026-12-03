-- Jawne uprawnienia dla Data API.
-- Nowe projekty Supabase nie nadają już automatycznie dostępu do nowych tabel w schemacie public
-- rolom anon/authenticated. Bez tego zapytania z aplikacji kończą się błędem "permission denied".
-- Dostęp do wierszy nadal ogranicza RLS (każda tabela ma włączone RLS i polityki per gospodarstwo).

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tabele dodawane w kolejnych migracjach dostaną te same uprawnienia.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
