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
| seed first admin | `npm run seed:admin` (needs `ADMIN_EMAIL` and `ADMIN_PASSWORD`, see below) |
| typecheck | `npm run typecheck` |

## Environment variables

Read only from the environment; the server refuses to start when one is missing. No `.env` file is committed (`.env` is gitignored).

- `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`: database connection.
- `PORT`: optional, HTTP port, default 3000.
- `POSTGRES_PASSWORD`: optional, read by `docker-compose.yml` only.

For the local Compose database: host `localhost`, port `54330`, user `planner`, database `planner`, password `planner-dev-only` by default (local development only; the database listens on 127.0.0.1 only). Set `POSTGRES_PASSWORD` before `docker compose up -d` to override it, and use the same value in `PGPASSWORD`.

## Migration convention

Files in `migrations/` are plain SQL run by the migrator inside one transaction each: they must not contain their own `BEGIN`/`COMMIT` or `CONCURRENTLY` statements.

## Seeding the first admin

`npm run seed:admin` creates the first admin account or gives the admin role to an existing verified one. It reads two variables, only from the environment (set them in the shell, never in a committed file):

- `ADMIN_EMAIL`: required; must be a PK address the sign-up domain table accepts (`@pk.edu.pl` or `@student.pk.edu.pl`), because sign-in looks up only those. The base role comes from the domain, as for any account; the admin role is an extra assignment on top.
- `ADMIN_PASSWORD`: required, never has a default and is never printed. Between 10 (the sign-up minimum) and 256 characters, in every environment.

It runs in one transaction and is safe to repeat. A new account is created verified, with an active `admin` assignment (`assigned_by` empty, scope empty). An existing verified account (e.g. from sign-up and e-mail verification) gets the assignment, and its password is never overwritten: change it through a password reset, not the seed. An existing unverified account is refused (exit code 1, nothing written), because anyone can sign up on someone else's PK address: remove it or verify it first. Demo accounts from the mobile app's mock data are never seeded.

```
ADMIN_EMAIL=admin@pk.edu.pl ADMIN_PASSWORD='<long secret>' npm run seed:admin
```
