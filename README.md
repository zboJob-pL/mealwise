# Mealwise

Planowanie jadłospisu dla domu: baza przepisów, automatyczny plan z gotowaniem co kilka dni, porcje dopasowane do celów kcal i makro każdej osoby oraz wspólna lista zakupów. Aplikacja webowa (PWA) po polsku, działa na iPhonie i w przeglądarce.

- Specyfikacja produktu: https://claude.ai/artifact/TvtWeFbnQ4isBSzzcw7qfW
- Uruchomienie i konfiguracja: [docs/SETUP.md](docs/SETUP.md)

## Stos

Next.js 16 (App Router, TypeScript, Tailwind CSS 4) · Supabase (Postgres z RLS, Auth, Storage, Realtime) · Vercel.

## Struktura

| Ścieżka | Co zawiera |
| --- | --- |
| `src/app/(app)` | ekrany po zalogowaniu: Dziś, Plan, Przepisy, Lista, Ustawienia |
| `src/app/actions` | akcje serwerowe (zapisy do bazy) |
| `src/lib` | logika: jednostki, wartości odżywcze, sesja |
| `supabase/migrations` | schemat bazy, reguły dostępu, katalog produktów |
| `supabase/tests` | testy migracji i RLS na zwykłym Postgresie |

## Skrypty

`npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run test:db`
