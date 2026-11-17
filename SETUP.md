# TheGoodPlanner — Instrukcja uruchomienia

Mobilna aplikacja planu zajęć dla Politechniki Krakowskiej zbudowana w [Expo](https://expo.dev) (React Native + Expo Router).

Szczegółowy zakres MVP i podział zadań znajdują się w [ROADMAP.md](./ROADMAP.md), a zasady techniczne w [AGENTS.md](./AGENTS.md).

## Wymagania

- **Node.js** (zalecany LTS, np. v22–v24) oraz `npm`
- Na telefonie: aplikacja **Expo Go** (Android / iOS) do podglądu na żywo

## Uruchomienie projektu po sklonowaniu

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

## Praca w zespole i przydatne komendy

- **Po pobraniu zmian (`git pull`):** jeśli zmienił się `package-lock.json`, uruchom `npm install`.
- **Dodawanie nowej paczki:** zawsze używaj `npx expo install <nazwa-paczki>` zamiast `npm install <nazwa-paczki>`, aby zachować wersje kompatybilne z aktualnym Expo SDK.
- **Sprawdzenie przed commitem / PR:**
  ```bash
  npx tsc --noEmit
  npx expo lint
  ```
- **Diagnostyka konfiguracji i zależności:**
  ```bash
  npx expo-doctor
  ```
- **Kod natywny (CNG):** nie tworzymy i nie edytujemy ręcznie folderów `ios/` i `android/` — konfiguracja natywna znajduje się w [app.json](./app.json).
