# Backend

Node 24 + TypeScript (run with `tsx`), Fastify, PostgreSQL 17, `pg`, `argon2`, `node:test`.

## Why `npm install` here

The root rule "use `npx expo install`" resolves package versions compatible with the Expo SDK. This is a plain Node server with no Expo dependency, so packages are added with `npm install <package>` inside `backend/`.

## Commands (run in `backend/`)

| Goal | Command |
|---|---|
| install | `npm install` |
| database | `docker compose up -d` (Postgres 17 on host port 54330) |
| start server | `npm start` (needs the variables below) |
| tests | `npm test` (files run one after another; migration tests use throwaway databases) |
| migrate | `npm run migrate` (applies new files from `migrations/`, safe to repeat) |
| typecheck | `npm run typecheck` |

## Environment variables

Read only from the environment; the server refuses to start when one is missing. No `.env` file is committed (`.env` is gitignored).

- `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`: database connection.
- `PORT`: optional, HTTP port, default 3000.
- `POSTGRES_PASSWORD`: optional, read by `docker-compose.yml` only.

For the local Compose database: host `localhost`, port `54330`, user `planner`, database `planner`, password `planner-dev-only` by default (local development only; the database listens on 127.0.0.1 only). Set `POSTGRES_PASSWORD` before `docker compose up -d` to override it, and use the same value in `PGPASSWORD`.

## Migration convention

Files in `migrations/` are plain SQL run by the migrator inside one transaction each: they must not contain their own `BEGIN`/`COMMIT` or `CONCURRENTLY` statements.
