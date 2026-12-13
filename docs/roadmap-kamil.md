# Roadmap: Kamil Klimas *(Historical snapshot — 2026-12-08)*

> [!NOTE]
> **Historical note (archived 2026-12-13):** `SCRUM-99` (PDF import backend), `SCRUM-100` (PDF import screen), and the `AGENTS.md` / `PRD v1.1` PDF scope update listed below are now **completed and merged on `main`**. Current project status lives in [`docs/project-status.md`](./project-status.md) and active section `*_todo.md` files. Only `SCRUM-86` (lecturer change notices backend) remains planned.

Open Jira work assigned to Kamil, in the order it should be done. Read 2026-12-08. Jira decides scope; the step plans live in each section's todo file. This file only orders the work and says how to run it.

## Run it

Needs once: Node 24, Docker Desktop (running), Python 3.13 (`py -3.13 --version` on Windows), `backend/.env` copied from `backend/.env.example` (with `CODE_HMAC_KEY` and `CORS_ORIGINS=http://localhost:8081`), and a root `.env` with `EXPO_PUBLIC_DEFAULT_COHORT_ID=<cohort uuid>` for the import screen (how to find it: `SETUP.md`), and an admin account: `npm --prefix backend run db:seed` with `SEED_DEMO_PASSWORD` set (demo accounts, dev only) or `npm --prefix backend run seed:admin` with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

```
npm run dev:all
```

Then open http://localhost:8081, sign in as the admin, go to the import screen and pick a PDF (the PDF option on that screen arrives with SCRUM-100; `POST /imports/pdf` exists since SCRUM-99).

What the command does, in order: checks the prerequisites and stops with one line each when one is missing, starts PostgreSQL and Mailpit (`docker compose up -d --wait`), applies migrations, creates `backend/pdf-reader/.venv` if it is missing or `requirements.txt` changed, then starts the backend (`[api]`) and the Expo web app (`[web]`) side by side, with `EXPO_PUBLIC_API_URL` pointing at the local backend unless you set it in the shell or in the root `.env`. Ctrl+C stops both; if one dies the other is stopped. The script is `scripts/dev-all.mjs`.

How the reader works: `spikes/SCRUM-79-pdf-demo/pdfplumber.md`; its own CLI and tests: `backend/pdf-reader/README.md`.

## Order of work

### 0. Housekeeping (no code)

- [ ] Epic SCRUM-36: every child ticket is done; close the epic.
- [ ] Branch `chore/pdf-import-scope` (PDF as an MVP source in `ROADMAP.md`, item P8) is not merged. Merge it or drop it: today `AGENTS.md` on `main` says the MVP is XLSX-only, while SCRUM-99 and SCRUM-100 build PDF import.
- [ ] Epic SCRUM-79 lists "PDF import in the app or the backend" as out of scope, but SCRUM-99 and SCRUM-100 sit under it. Ask the team to update the epic or move both stories.

### 1. SCRUM-99 PDF import on the backend (section: plan-import)

Branch `feat/SCRUM-99-pdf-import-backend`. Steps and their state are in `docs/sections/plan-import/plan-import_todo.md`. Done in this order: contract first, then the items below.

1. Reader package: move `read_cards.py` and the grid extractor out of `spikes/` into `backend/pdf-reader/` as one CLI that takes PDF paths and a layout and prints JSON to stdout; Python tests move with it.
2. One command: root `npm run dev:all` and the Python setup in `backend/README.md` (the "Run it" section above becomes true).
3. Runner in Node: spawn the reader with a time limit, map its JSON to `ParsePlanResult` (`backend/src/imports/plan-parser.ts`), unit tests with the sample PDFs.
4. `POST /imports/pdf`: admin only, up to 7 files, 10 MB, `%PDF` magic bytes, layout field (`grid` or `cards`), saved through `import-repo.ts`; 422 for a scan or an unknown layout; integration tests for every acceptance criterion.

Done when: the seven acceptance criteria of SCRUM-99 have tests and the backend definition of done is green.

### 2. SCRUM-100 PDF option on the admin import screen (section: plan-import)

Branch `feat/SCRUM-100-pdf-import-screen`. Depends on SCRUM-99 (`POST /imports/pdf` in the contract).

1. Service: `src/services/plan-import-http.ts` sends PDF files and the layout; pure file validation in `src/data/import-file.ts` accepts `.pdf`.
2. Screen: layout picker (IMF grid, FK Planer cards), up to 7 FK Planer files, Polish 422 messages, files kept when offline.

Done when: in the browser (`npm run dev:all`) the IMF PDF imports and shows the report with 15 classes; frontend definition of done is green.

### 3. SCRUM-86 Lecturer change notices on the backend (section: changes-notifications)

Not in the current sprint (the sprint holds SCRUM-99 and SCRUM-100 only). Branch `feat/SCRUM-86-change-notices-backend`.

- Depends on: SCRUM-51, SCRUM-83, SCRUM-84, SCRUM-53 (all done) and SCRUM-85 (lecturer plan endpoints, not on `main` yet). Check its status when the sprint that holds SCRUM-86 starts.
- Used by SCRUM-94 (Kacper Koczera, lecturer form on the backend): agree the payload in the contract first.

Done when: the four acceptance criteria of SCRUM-86 have tests (cancel, 403 on a foreign class, history of room or time change, plan version bump).

## Risks

- The FK Planer reader was written and scored on one sample (8/8 is an upper bound) and depends on the browser print settings.
- Python next to Node is a second runtime on every machine and in CI (CI installs it and runs the reader tests and `pip-audit`).
- FK Planer also has an Excel export and a JSON snapshot, which are better sources than a printed PDF for Informatyka (SCRUM-81 findings).
