# TheGoodPlanner — Instrukcja uruchomienia

Mobilna aplikacja planu zajęć dla Politechniki Krakowskiej zbudowana w [Expo](https://expo.dev) (React Native + Expo Router), z backendem w Node.js 24, Fastify v5 i PostgreSQL 17.

Szczegółowy zakres MVP i wymagania znajdują się w [docs/product/prd.md](./docs/product/prd.md) oraz [docs/product/srs.md](./docs/product/srs.md), opis backendu i zmiennych środowiskowych w [backend/README.md](./backend/README.md), a zasady techniczne w [AGENTS.md](./AGENTS.md).

## Wymagania

- **Node.js `>=24`** (wymagany przez backend i zgodny z aplikacją Expo) oraz `npm`
- Na telefonie: aplikacja **Expo Go** (Android / iOS) do podglądu na żywo
- **Docker + Docker Compose** — opcjonalne przy pracy wyłącznie nad frontendem, wymagane do uruchomienia lokalnej bazy PostgreSQL 17 w `backend/`
- **Python 3.13** — tylko do importu planu z PDF (czytnik `backend/pdf-reader/`); na Windows ma działać `py -3.13 --version`

## Uruchomienie projektu po sklonowaniu (frontend)

```bash
git clone https://github.com/Projekt-Biznesowy/TheGoodPlanner.git
cd TheGoodPlanner
npm install
npx expo start
```

Po uruchomieniu serwera Metro w terminalu:
- **Telefon (Expo Go):** zeskanuj kod QR (komputer i telefon muszą być w tej samej sieci Wi-Fi). Jeśli sieć uczelniana lub firmowa blokuje ruch lokalny, uruchom serwer z tunelem:
  ```bash
  npx expo start --tunnel
  ```
- **Przeglądarka (Web):** wciśnij `w` w terminalu lub uruchom `npx expo start --web`
- **Emulator Androida:** wciśnij `a` w terminalu lub uruchom `npx expo start --android`

## Uruchomienie backendu, Mailpit i integracja logowania (opcjonalnie)

Domyślnie (bez ustawionej zmiennej `EXPO_PUBLIC_API_URL`) aplikacja działa na lokalnym mocku (`"KONTA DEMO"` są włączone), więc backend nie jest potrzebny do samego podglądu UI. Po ustawieniu `EXPO_PUBLIC_API_URL` logowanie/rejestracja (`auth`), plan zajęć (`plans`: `GET /plans/version`, `GET /plans/my`) oraz import planów przez administratora (`imports`: XLSX/XLS i PDF) łączą się z backendem Fastify, natomiast pozostałe domeny (grupy na ekranie wyboru, prośby o zmianę grupy, zgłoszenia zmian, propozycje sal, powiadomienia) nadal korzystają z mocków. Aby uruchomić lokalne API, PostgreSQL 17, skrzynkę Mailpit i połączyć aplikację z backendem:

1. Skopiuj plik przykładowy zmiennych środowiskowych (plik `backend/.env` jest ignorowany przez gita — nie commituj go):
   - bash / zsh: `cp backend/.env.example backend/.env`
   - PowerShell: `Copy-Item backend\.env.example backend\.env`
   Uzupełnij `CODE_HMAC_KEY` w `backend/.env` (64 znaki hex, np. wygenerowane przez `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`). W `backend/.env.example` są już ustawione lokalne wartości dla Mailpit (`SMTP_URL`, `MAIL_FROM`) oraz CORS dla wersji web (`CORS_ORIGINS=http://localhost:8081`).
2. Zainstaluj zależności backendu:
   ```bash
   npm --prefix backend install
   ```
3. Uruchom bazę PostgreSQL 17 i skrzynkę e-mail **Mailpit** w Dockerze i poczekaj, aż oba kontenery będą gotowe:
   ```bash
   docker compose -f backend/docker-compose.yml up -d --wait
   ```
   Skrzynka dev Mailpit działa pod adresem `http://127.0.0.1:54332` — trafiają tam wszystkie 6-cyfrowe kody weryfikacyjne i resetu hasła.
4. Zastosuj migracje (opcjonalnie zasil też bazę 4 zweryfikowanymi kontami demo dla dev/test — wymaga `SEED_DEMO_PASSWORD` w `backend/.env` lub zmiennej środowiskowej):
   ```bash
   npm --prefix backend run db:migrate
   npm --prefix backend run db:seed
   ```
5. Uruchom serwer backendu i sprawdź endpoint zdrowia (`http://localhost:3000/health`):
   ```bash
   npm --prefix backend run dev
   ```
6. Uruchom aplikację Expo ze zmienną `EXPO_PUBLIC_API_URL` wskazującą na lokalny backend:
   - bash / zsh (Web): `EXPO_PUBLIC_API_URL=http://localhost:3000 npx expo start --web`
   - PowerShell (Web): `$env:EXPO_PUBLIC_API_URL="http://localhost:3000"; npx expo start --web`
   - Na telefonie w tej samej sieci Wi-Fi zamiast `localhost` podaj adres IP komputera dokładnie w postaci `http://192.168.x.x:3000` (klient HTTP w trybie dev dopuszcza w sieci lokalnej wyłącznie ten wzorzec i blokuje inne adresy HTTP dla żądań z hasłem lub tokenem; w innych sieciach użyj `https://`). Ponieważ ruch `http://` przesyła hasło i token bez szyfrowania, loguj się tak wyłącznie na konta testowe.

Po ustawieniu `EXPO_PUBLIC_API_URL` warstwa `src/services/auth.ts` przełącza się na `src/services/auth-http.ts` + `src/services/http-client.ts`, a sekcja `"KONTA DEMO"` zostaje ukryta. Gdy backend jest niedostępny, ekrany logowania i rejestracji wyświetlają polski komunikat błędu sieciowego bez wyłączania aplikacji, a zapisana sesja i plan na urządzeniu pozostają dostępne offline. Usunięcie lub wyczyszczenie `EXPO_PUBLIC_API_URL` przywraca tryb mock.

Pełna lista skryptów, zmiennych środowiskowych i opis `seed:admin` znajduje się w [backend/README.md](./backend/README.md).

## Jedna komenda: baza, backend i web (`npm run dev:all`)

Gdy chcesz przetestować cały przepływ lokalnie (np. import PDF w przeglądarce), po jednorazowym przygotowaniu wystarczy z katalogu głównego:

```bash
npm run dev:all
```

Jednorazowo potrzebujesz:

1. Uruchomionego Docker Desktop i Pythona 3.13.
2. `backend/.env` skopiowanego z `backend/.env.example` (z uzupełnionym `CODE_HMAC_KEY`). Plik musi zawierać `CORS_ORIGINS=http://localhost:8081`, inaczej przeglądarka zablokuje API; komenda sprawdza to na starcie.
3. Pliku `.env` w katalogu głównym (ignorowany przez gita) z id rocznika, do którego ekran importu wgrywa plany:
   ```
   EXPO_PUBLIC_DEFAULT_COHORT_ID=<uuid rocznika>
   ```
   UUID rocznika (po `npm --prefix backend run db:seed` lub `db:seed-plan`) odczytasz poleceniem `docker compose -f backend/docker-compose.yml exec db psql -U planner -d planner -c "select id, academic_year, semester from cohort"`. Bez tej zmiennej ekran importu pokaże "nie skonfigurowano".

Komenda po kolei: sprawdza wymagania (Docker, `backend/.env`, Python 3.13, `backend/node_modules`), uruchamia PostgreSQL i Mailpit (`docker compose up -d --wait`), stosuje migracje, tworzy `backend/pdf-reader/.venv` z `requirements.txt` (tylko gdy brak środowiska albo zmienił się plik wymagań), po czym uruchamia backend (`[api]`) i Expo web (`[web]`) obok siebie z `EXPO_PUBLIC_API_URL=http://localhost:3000` (port z `PORT` w `backend/.env`; własna wartość `EXPO_PUBLIC_API_URL` z powłoki albo z głównego `.env` ma pierwszeństwo). Aplikacja: http://localhost:8081. Ctrl+C zatrzymuje oba procesy; gdy jeden zakończy się sam, drugi też jest zatrzymywany.

Jeśli `db:migrate` zgłosi, że tabela już istnieje, lokalna baza pochodzi ze starszego schematu: `npm --prefix backend run db:reset` (kasuje dane lokalne).

## Praca w zespole i przydatne komendy

- **Po pobraniu zmian (`git pull`):** jeśli zmienił się `package-lock.json` (w katalogu głównym lub w `backend/`), uruchom odpowiednio `npm install` albo `npm --prefix backend install`.
- **Dodawanie nowej paczki:**
  - we frontendzie używaj zawsze `npx expo install <nazwa-paczki>` (dobierze wersję zgodną z Expo SDK),
  - w backendzie używaj zwykłego `npm install <nazwa-paczki>` wewnątrz katalogu `backend/` (nie używaj tam `npx expo install`).
- **Sprawdzenie przed commitem / PR:**
  - Frontend (na świeżym klonie przed pierwszym `npx expo start` warto uruchomić `npx expo customize tsconfig.json`, aby wygenerować `expo-env.d.ts`):
    ```bash
    npx expo lint
    npx tsc --noEmit
    npm test
    ```
  - Backend (przy uruchomionym PostgreSQL dla `test`):
    ```bash
    npm --prefix backend run lint
    npm --prefix backend run typecheck
    npm --prefix backend test
    ```
- **Diagnostyka konfiguracji i zależności Expo:**
  ```bash
  npx expo-doctor
  ```
- **Kod natywny (CNG):** nie tworzymy i nie edytujemy ręcznie folderów `ios/` i `android/` — konfiguracja natywna znajduje się w [app.json](./app.json).
