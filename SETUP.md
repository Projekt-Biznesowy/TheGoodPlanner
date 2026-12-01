# TheGoodPlanner — Instrukcja uruchomienia

Mobilna aplikacja planu zajęć dla Politechniki Krakowskiej zbudowana w [Expo](https://expo.dev) (React Native + Expo Router), z backendem w Node.js 24, Fastify v5 i PostgreSQL 17.

Szczegółowy zakres MVP i podział zadań znajdują się w [ROADMAP.md](./ROADMAP.md), opis backendu i zmiennych środowiskowych w [backend/README.md](./backend/README.md), a zasady techniczne w [AGENTS.md](./AGENTS.md).

## Wymagania

- **Node.js `>=24`** (wymagany przez backend i zgodny z aplikacją Expo) oraz `npm`
- Na telefonie: aplikacja **Expo Go** (Android / iOS) do podglądu na żywo
- **Docker + Docker Compose** — opcjonalne przy pracy wyłącznie nad frontendem, wymagane do uruchomienia lokalnej bazy PostgreSQL 17 w `backend/`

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

## Uruchomienie backendu i PostgreSQL (opcjonalnie)

Aplikacja mobilna działa obecnie na danych testowych (`mock`), więc backend nie jest potrzebny do samego podglądu UI. Aby uruchomić API i bazę PostgreSQL 17 lokalnie:

1. Skopiuj plik przykładowy zmiennych środowiskowych (plik `backend/.env` jest ignorowany przez gita — nie commituj go):
   - bash / zsh: `cp backend/.env.example backend/.env`
   - PowerShell: `Copy-Item backend\.env.example backend\.env`
2. Zainstaluj zależności backendu:
   ```bash
   npm --prefix backend install
   ```
3. Uruchom bazę PostgreSQL 17 w Dockerze i poczekaj aż będzie gotowa:
   ```bash
   docker compose -f backend/docker-compose.yml up -d --wait
   ```
4. Zastosuj migracje (opcjonalnie zasil też bazę 4 zweryfikowanymi kontami demo dla dev/test — wymaga `SEED_DEMO_PASSWORD` w `backend/.env` lub zmiennej środowiskowej):
   ```bash
   npm --prefix backend run db:migrate
   npm --prefix backend run db:seed
   ```
5. Uruchom serwer backendu i sprawdź endpoint zdrowia (`http://localhost:3000/health`):
   ```bash
   npm --prefix backend run dev
   ```

Pełna lista skryptów, zmiennych środowiskowych i opis `seed:admin` znajduje się w [backend/README.md](./backend/README.md).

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
