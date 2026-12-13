# TheGoodPlanner

Mobile-first class schedule application for Politechnika Krakowska (PK), built with [Expo](https://expo.dev) (SDK 58), React Native, and Expo Router, paired with a Node.js 24 + Fastify v5 + PostgreSQL 17 backend.

The MVP supports four roles (`student`, `starosta`, `lecturer`, `admin`) around an offline-first schedule flow: admins import a PK timetable (`.xlsx`/`.xls` or text-layer `.pdf`: IMF grid or FK Planer day cards), students pick their groups once, lecturers submit class change notices, and affected users receive updates. Today the project is in active MVP implementation: auth, accounts, authorization, starosta assignment, XLSX/PDF plan import, groups, the plans API (`GET /plans/version`, `GET /plans/my`), and the offline plan repository run against the Fastify backend when `EXPO_PUBLIC_API_URL` is configured (falling back to mocks otherwise), while change notices, room proposals, push notifications, and local reminders remain planned on the backend.

For detailed MVP scope and requirements, see [docs/product/prd.md](./docs/product/prd.md) and [docs/product/srs.md](./docs/product/srs.md). For Polish setup instructions, see [SETUP.md](./SETUP.md), for backend setup and endpoints, see [backend/README.md](./backend/README.md), and for technical/AI agent conventions, see [AGENTS.md](./AGENTS.md).

## Quick Start

### Frontend (Expo app)

```bash
npm install
npx expo start
```

From the Metro terminal:
- **Phone (Expo Go):** scan the QR code (computer and phone on the same Wi-Fi, or run `npx expo start --tunnel` if campus Wi-Fi blocks local traffic).
- **Web browser:** press `w` in the Metro terminal or run `npx expo start --web`.
- **Android emulator:** press `a` or run `npx expo start --android`.

### Full local stack (PostgreSQL + Mailpit + Backend + Expo Web)

```bash
npm run dev:all
```

Requires Docker Desktop, Python 3.13, `backend/.env` (from `backend/.env.example` with `CODE_HMAC_KEY`), and a root `.env` (from `.env.example` with `EXPO_PUBLIC_DEFAULT_COHORT_ID` for admin imports). See [SETUP.md](./SETUP.md).

### Backend (Fastify + PostgreSQL 17)

```bash
cp backend/.env.example backend/.env   # PowerShell: Copy-Item backend\.env.example backend\.env
npm --prefix backend install
docker compose -f backend/docker-compose.yml up -d --wait
npm --prefix backend run db:migrate
npm --prefix backend run dev
```

Verify with `curl http://localhost:3000/health`. Full backend env vars, seed scripts, and endpoint documentation live in [backend/README.md](./backend/README.md).

## Repository Structure

Frontend (`src/`) and backend (`backend/`) are independent npm packages and never import from each other.

```text
src/
  app/          Expo Router routes only, grouped by role (student/, lecturer/, starosta/, admin/)
                plus sign-up.tsx, verify-email.tsx, and group-choice.tsx
  components/   Shared shell components (AppTabs, WeekGrid, ExportSheet, Icon, etc.)
    ui/         Figma-aligned UI primitives (Button, TextField, ClassCard, TypeBadge, StatusBadge, ...)
  constants/    theme.ts: light/dark Colors, Inter typography (font(), Type), Spacing, Radius, badges
  data/         Pure domain logic, validation rules, and mock fixtures
  hooks/        Shared React hooks (theme, color scheme, request state, network status)
  services/     API client layer: *-types.ts contracts, entry points, mock & HTTP clients, device storage
  state/        React context providers & pure state logic (session.tsx, home-route.ts, plan-repository.tsx,
                plan-personalization.tsx, theme-preference.tsx, preferences.tsx, notifications.tsx, room-proposals.tsx)
backend/
  src/          Fastify v5 app, config/env, pg pool, accounts/, auth/ guard, groups/, imports/,
                plans/ (GET /plans/version, GET /plans/my, expander), mail/, session/ store
  pdf-reader/   Python 3.13 pdfplumber CLI for text-layer PDF import (IMF grid, FK Planer cards)
  migrations/   Numbered .sql migrations applied by node-pg-migrate
  scripts/      db:migrate, db:reset, db:seed, db:seed-plan, and seed:admin runners
  test/         node:test unit and PostgreSQL integration tests
  docker-compose.yml  Local PostgreSQL 17 (127.0.0.1:54330) and Mailpit (127.0.0.1:54331/54332)
contract/
  openapi.yaml  Shared OpenAPI 3.1 API contract
docs/
  product/      prd.md (v1.1 MVP scope) and srs.md (verifiable requirements)
  decisions.md  Lightweight ADR log
  architecture.md     System overview across sections
  database/           MVP database model and ERD (SCRUM-47)
  sections/           Per-section AGENTS.md, architecture.md, and *_todo.md plans
.github/
  workflows/ci.yml    GitHub Actions CI for app and backend
assets/               Fonts, icons, and images
spikes/               Isolated technical spikes (e.g. SCRUM-41-auth)
```

## Useful Commands

### Frontend

```bash
npx expo install <package>  # Always use instead of npm install for SDK-compatible packages
npx expo lint               # ESLint check
npx tsc --noEmit            # TypeScript check
npm test                    # Run Jest unit tests
npx expo-doctor             # Diagnose Expo config and dependency versions
```

### Backend

```bash
npm --prefix backend run lint        # ESLint check
npm --prefix backend run typecheck   # TypeScript check
npm --prefix backend test            # Unit & PostgreSQL integration tests (requires TEST_DATABASE_URL)
npm --prefix backend run db:migrate  # Apply pending .sql migrations
npm --prefix backend run db:reset    # Drop/recreate public schema and reapply migrations (non-prod only)
npm --prefix backend run db:seed     # Seed dev demo accounts (needs SEED_DEMO_PASSWORD, non-prod only)
```
