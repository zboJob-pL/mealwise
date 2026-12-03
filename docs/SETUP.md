# Uruchomienie Mealwise

Potrzebne są dwa darmowe konta: **Supabase** (baza danych i logowanie) i **Vercel** (hosting aplikacji).
Całość zajmuje około 20 minut. Żadnych kluczy nie wklejaj do czatu ani do repozytorium, tylko w miejsca opisane niżej.

## 1. Supabase: projekt i baza

1. Załóż konto na [supabase.com](https://supabase.com) i utwórz projekt (region: **Central EU (Frankfurt)**). Zapisz hasło do bazy w menedżerze haseł.
2. Wgraj strukturę bazy. Najprościej przez GitHub (migracje będą się wtedy wgrywać same po każdym scaleniu PR):
   - Supabase → avatar w prawym górnym rogu → **Account preferences → Access Tokens** → utwórz token.
   - GitHub → repozytorium → **Settings → Secrets and variables → Actions → New repository secret**, dodaj trzy sekrety:
     - `SUPABASE_ACCESS_TOKEN`: token z poprzedniego kroku,
     - `SUPABASE_PROJECT_ID`: identyfikator projektu (część adresu `https://<ID>.supabase.co`, widoczny też w **Project Settings → General**),
     - `SUPABASE_DB_PASSWORD`: hasło do bazy z punktu 1.
   - GitHub → **Actions → Wgraj migracje do Supabase → Run workflow**.

   Wariant ręczny: Supabase → **SQL Editor**, wklej po kolei pliki z `supabase/migrations/` (w kolejności nazw) i uruchom każdy.

## 2. Supabase: logowanie

1. **Authentication → URL Configuration**
   - *Site URL*: adres aplikacji z Vercela, np. `https://mealwise.vercel.app` (na razie możesz wpisać go po kroku 4),
   - *Redirect URLs*: dodaj `https://mealwise.vercel.app/auth/callback` oraz `http://localhost:3000/auth/callback`.
2. **Logowanie przez Google** (zalecane jako główny sposób logowania):
   - [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → utwórz projekt → **OAuth consent screen** (typ *External*, nazwa *Mealwise*) → **Credentials → Create credentials → OAuth client ID → Web application**.
   - *Authorized redirect URI*: adres z Supabase → **Authentication → Sign In / Providers → Google** (wygląda jak `https://<ID>.supabase.co/auth/v1/callback`).
   - Skopiuj *Client ID* i *Client secret* do tego samego ekranu w Supabase i włącz Google.
3. **Logowanie e-mailem na start działa bez dodatkowej konfiguracji**, z dwoma ograniczeniami wbudowanej poczty Supabase:
   - mail zawiera tylko link (bez 6-cyfrowego kodu), więc otwórz go w tej samej przeglądarce, w której logujesz się do aplikacji,
   - Supabase wysyła maile tylko na adresy członków zespołu projektu Supabase i tylko kilka na godzinę. Domownicy powinni więc logować się przez Google.
4. **Później, opcjonalnie: własna poczta (SMTP)**. Jest potrzebna, żeby logować się e-mailem bez ograniczeń i dostawać kod do aplikacji zainstalowanej na iPhonie. Supabase pozwala zmienić szablon maila dopiero po jej podłączeniu.
   - [resend.com](https://resend.com) → załóż konto → **Domains → Add Domain** i dodaj rekordy DNS u dostawcy domeny (bez własnej domeny Resend wysyła tylko na Twój adres).
   - **API Keys → Create API Key** (uprawnienie *Sending access*).
   - Supabase → **Authentication → Emails → SMTP Settings** → włącz: host `smtp.resend.com`, port `465`, użytkownik `resend`, hasło = klucz API z Resend, nadawca np. `logowanie@twojadomena.pl`, nazwa `Mealwise`. Klucz wpisuj tylko tam, nigdy w czacie.
   - Następnie **Authentication → Emails → Magic Link**: temat `Logowanie do Mealwise`, treść skopiuj z `supabase/templates/magic_link.html` (dodaje 6-cyfrowy kod).

## 3. Klucze dla aplikacji

Supabase → **Project Settings → API Keys** (oraz **Data API** dla adresu). Potrzebne są dwie wartości, obie publiczne z założenia (chroni je RLS w bazie):

| Zmienna | Skąd |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ID>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | klucz *Publishable* (`sb_publishable_…`) |
| `NEXT_PUBLIC_SITE_URL` | adres aplikacji, np. `https://mealwise.vercel.app` |

Klucza *Secret* / *service_role* aplikacja nie potrzebuje. Nie wpisuj go nigdzie.

## 4. Vercel: hosting

1. [vercel.com](https://vercel.com) → zaloguj się przez GitHub → **Add New → Project** → wybierz repozytorium `mealwise`.
2. W **Environment Variables** wpisz trzy zmienne z tabeli powyżej (i opcjonalnie `ANTHROPIC_API_KEY`, krok 5) → **Deploy**.
3. Po wdrożeniu wróć do kroku 2.1 i wpisz właściwy adres w Supabase.

## 5. Import przepisów z linku (AI, opcjonalnie)

Bez tego kroku wszystko działa, tylko przycisk „Z linku” pokaże, że import jest wyłączony.

1. Klucz API Claude: [platform.claude.com](https://platform.claude.com) → **API Keys → Create Key**. Ustaw w konsoli miesięczny limit wydatków (np. 5 USD).
2. Vercel → projekt → **Settings → Environment Variables** → dodaj `ANTHROPIC_API_KEY` z tym kluczem (środowisko *Production*) → zrób ponowne wdrożenie (**Deployments → Redeploy**).
3. Klucz jest tajny: wpisuj go tylko w Vercel, nigdy w czacie, w repozytorium ani w pliku `.env.example`.

Import korzysta z modelu Claude Opus 5.5 z włączonym zapasowym modelem: jeśli główny model odmówi, API samo spróbuje modelem zapasowym. Gospodarstwo ma limit 40 importów miesięcznie (stała `MONTHLY_IMPORT_LIMIT`). Produkty, których nie ma w katalogu, trafiają do produktów gospodarstwa z wartościami odżywczymi oszacowanymi przez AI.

## 6. iPhone

Otwórz adres aplikacji w Safari → **Udostępnij → Dodaj do ekranu początkowego**. Aplikacja działa też normalnie w przeglądarce na telefonie i komputerze.

## Praca lokalna (dla programisty)

```bash
cp .env.example .env.local   # uzupełnij wartości
npm install
npm run dev                  # http://localhost:3000
npm test                     # testy logiki
npm run test:db              # testy migracji i RLS na lokalnym Postgresie (bez Dockera)
```

Z Dockerem można też uruchomić pełny lokalny Supabase: `npx supabase start` (konfiguracja w `supabase/config.jsonc`).
