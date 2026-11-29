# SCRUM-41 auth spike

Throwaway proof of concept for SCRUM-41. The findings carry over to the real backend; this code does not.

Stack: Node 24 + TypeScript (`tsx`), Fastify, PostgreSQL 17 (Docker Compose), `pg`, `argon2` (argon2id), `jose`, `node:test`.

This is a plain Node server with its own `package.json`. Install with `npm install` here, not `npx expo install`: that command resolves Expo SDK versions and does not apply to a Node server.

The Docker Compose setup is for local development only. Its credentials are spike-only values and must never be reused.

## Commands

```
docker compose up -d
npm install
npm run seed
npm test
npm run typecheck
```

Seeded accounts: `student@student.pk.edu.pl` (student) and `admin@pk.edu.pl` (admin). Both use the password from env `SEED_PASSWORD`, default `spike-only-seed-pw`.

Database: `postgres://spike:spike-only-pw@localhost:54329/auth_spike` (override with `DATABASE_URL`).

## Verify hashing

```
docker compose exec db psql -U spike -d auth_spike -c "SELECT email, password_hash FROM app_user;"
```

Every hash must start with `$argon2id$`.
