# System Architecture — TheGoodPlanner

Overview of the system architecture across sections. Each section's `docs/sections/<section>/architecture.md` covers implementation details and local decisions. Product scope and requirements live in [`docs/product/prd.md`](./product/prd.md) and [`docs/product/srs.md`](./product/srs.md), active tickets live in [Jira (`SCRUM`)](https://projektbiznesowy.atlassian.net/jira/software/projects/SCRUM/boards/1), and team decisions are recorded in [Confluence (`PB`)](https://projektbiznesowy.atlassian.net/wiki/spaces/PB/folder/12353537) and [`docs/decisions.md`](./decisions.md).

---

## 1. Component diagram

```text
┌──────────────────────── Expo app (src/) ────────────────────────────┐
│  routes (src/app/: student, starosta, lecturer, admin, onboarding)  │
│    → state and pure domain logic (src/state/, src/data/, src/hooks/)│
│    → single API client layer (src/services/*-types.ts, *.ts         │
│                               → mock | http via http-client.ts)     │
│  device storage: session (expo-secure-store / localStorage),        │
│                  plan snapshot (expo-file-system / localStorage),   │
│                  local reminders (planned)                          │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ REST API (OpenAPI 3.1, HTTPS) + Expo Push (planned)
┌──────────────────────── Backend (backend/, Node 24 + Fastify v5) ───┐
│  auth/guard (default deny, ownership) · accounts/ · session/ · mail/│
│  groups/ · plans/ (GET /plans/version, GET /plans/my, expander)     │
│  imports/ (XLSX/XLS + Python pdfplumber subprocess for PDF)         │
│  changes/ (planned) · notifications + outbox worker (planned)       │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ parameterized SQL (pg)
                        PostgreSQL 17 (migrations in backend/migrations/)
```

- Frontend (`src/`) and backend (`backend/`) are separate npm packages and never import from each other. They share the API contract in [`contract/openapi.yaml`](../contract/openapi.yaml).
- Each backend module maps to a domain section in `docs/sections/<section>/` and communicates through the shared PostgreSQL schema documented in [`docs/database/AGENTS.md`](./database/AGENTS.md).

---

## 2. Cross-section flows

| Flow | Path | Sections |
|---|---|---|
| **Sign-up and sign-in** | App auth screens → `src/services/auth.ts` → `POST /auth/*` → 6-digit SMTP code (Mailpit in dev) → session token in `expo-secure-store` (`localStorage` on web) | `accounts`, `contract-integration` |
| **Plan import (XLSX/XLS and PDF)** | Admin screen → `POST /imports/xlsx` or `POST /imports/pdf` (10 MB per file, magic-byte validation) → INF/MAT XLSX/XLS parser or `pdfplumber` subprocess → transactional persistence preserving `student_group` and `group_membership` | `plan-import` |
| **Group choice** | One-time group choice screen → `GET /groups` + `PUT /users/me/groups` (transaction with `FOR UPDATE`) → later changes require a starosta-approved request | `schedule`, `accounts` |
| **Main plan and offline cache** | `PlanRepositoryProvider` renders the local snapshot first → refreshes via `backend/src/plans/` (`GET /plans/version`, `GET /plans/my` with `If-None-Match` / `ETag` / `X-Plan-Version` / `X-Plan-Hash` and `304 Not Modified`) → applies personalization overlay | `schedule`, `contract-integration` |
| **Calendar export (`.ics`)** | Client-side `.ics` generator (`Europe/Warsaw`, week A/B, holidays, cancellations) reading from `usePlanRepository()` | `schedule` |
| **Change notice (planned)** | Lecturer submits change → ownership check → recompute occurrences, bump `plan_version`/`plan_hash`, and write `notification` + `outbox_event` in one transaction → push signal | `changes-notifications`, `schedule` |
| **Room change proposal (planned)** | Starosta proposes for their dean group → lecturer accepts (becomes a change notice) or rejects | `changes-notifications` |
| **Offline reminders (planned)** | Local notifications scheduled on the device from the cached plan | `changes-notifications`, `schedule` |

---

## 3. Key architectural decisions

1. **Separate frontend and backend packages:** `src/` (Expo / React Native / Expo Router) and `backend/` (Node 24 + Fastify v5 + PostgreSQL 17) are independent npm packages connected via [`contract/openapi.yaml`](../contract/openapi.yaml). See [`backend/README.md`](../backend/README.md) for local setup.
2. **Local-first with version/hash sync:** On startup the app displays the cached per-user plan snapshot and syncs in the background using `ETag`, `X-Plan-Version`, and `X-Plan-Hash` (`304 Not Modified` avoids re-downloading unchanged plans). When offline or on server errors, the cached plan remains visible with a stale banner.
3. **Plans read module (`backend/src/plans/`):** `GET /plans/version` and `GET /plans/my` (`routes.ts`, `plan-repo.ts`, `plan-expander.ts`) guard access with `read-own-plan`, expand series into semester occurrences with week A/B and holiday rules, support `weekStart` or `from`/`to` ranges, return `409 groups-not-chosen` before group selection, and emit `ETag`/`X-Plan-Version`/`X-Plan-Hash` headers (`304` on matching `If-None-Match`).
4. **Own accounts and server-side sessions:** E-mail + password accounts (`argon2id`) verified with 6-digit HMAC-SHA-256 codes over SMTP; role derived from the PK domain (`student.pk.edu.pl`, `doktorant.pk.edu.pl` → `student`; `pk.edu.pl` → `lecturer`). Opaque 32-byte tokens are stored as SHA-256 hashes in PostgreSQL (`session`), so revocation and role changes take effect immediately on the next request.
5. **Centralized authorization (`default deny`):** Every backend route explicitly declares `'public'`, a role list, or `{ action, resource }`. Effective role and resource ownership are checked against PostgreSQL on every request. See [`permissions.md`](./sections/accounts/permissions.md) and [`security.md`](./sections/accounts/security.md).
6. **PDF reader in an isolated subprocess:** Parsing text-layer PDFs (`grid` layout for IMF, `cards` layout for 1–7 FK Planer day files) runs in a Python 3.13 `pdfplumber` CLI (`backend/pdf-reader/`) invoked with a hard timeout so malformed files cannot block the Fastify event loop. Scans without a text layer and timeouts return `422` without modifying the existing plan.
7. **Transactional outbox for change notifications (planned):** `notification` and `outbox_event` rows are written in the same transaction as the plan change; a separate worker sends Expo Push with retries/backoff and removes dead tokens.

---

## 4. Data model

The PostgreSQL 17 physical schema (**27 tables, 17 enums**, managed by numbered `.sql` migrations `0001`–`0010` in `backend/migrations/`) is documented in [`docs/database/AGENTS.md`](./database/AGENTS.md) and [`schema-details.md`](./database/schema-details.md), with conceptual ERD sources (`SCRUM-47`) in [`schema-erd.dbml`](./database/schema-erd.dbml) and [`schema-erd.svg`](./database/schema-erd.svg).

---

## 5. Where knowledge goes

- **Scope and acceptance criteria:** [Jira (`SCRUM`)](https://projektbiznesowy.atlassian.net/jira/software/projects/SCRUM/boards/1), [`docs/product/prd.md`](./product/prd.md), and [`docs/product/srs.md`](./product/srs.md).
- **Team decisions and rationale:** [Confluence (`PB`)](https://projektbiznesowy.atlassian.net/wiki/spaces/PB/folder/12353537).
- **API contract:** [`contract/openapi.yaml`](../contract/openapi.yaml).
- **Database schema and ERD:** [`docs/database/AGENTS.md`](./database/AGENTS.md).
- **Section design and step plans:** `docs/sections/<section>/architecture.md` and `docs/sections/<section>/<section>_todo.md`.
