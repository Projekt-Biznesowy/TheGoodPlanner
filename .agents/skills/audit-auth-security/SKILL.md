---
name: audit-auth-security
description: Security and authorization audit covering accounts, roles, default-deny guards, sessions, rate limits, SQL injection, XSS, file uploads, log redaction, secret hygiene, AI tool safety rules, and all 25 Security BINGO checks (A1–E5).
---

# Skill: `audit-auth-security`

## 1. Purpose and when to use
Use this skill before opening or approving a pull request that touches `backend/src/accounts/`, `backend/src/session/`, `backend/src/auth/`, `backend/src/imports/`, new API routes, authentication/storage/link handling on the frontend, or AI/repository configuration files.

## 2. Required context before starting
1. Follow root `AGENTS.md` rules 4–5 and Git rules (already loaded in context).
2. Read [`docs/sections/accounts/AGENTS.md`](../../../docs/sections/accounts/AGENTS.md), [`docs/sections/accounts/permissions.md`](../../../docs/sections/accounts/permissions.md), and [`docs/sections/accounts/security.md`](../../../docs/sections/accounts/security.md).

## 3. Audit procedure (all 5 areas are mandatory)

1. **Authorization and permission matrix (`default deny`):**
   - Every route explicitly declares `config.access` (`'public'`, a role list, or `{ action, resource }`) in `backend/src/auth/guard.ts` / `permissions.ts`.
   - Effective role is computed server-side from PostgreSQL on every request (`admin` > `starosta` > domain role); client-supplied roles are ignored.
   - `starosta` ↔ dean group `1:1` constraint is enforced; revocation takes effect on the next request without signing the user out.
   - Foreign and nonexistent resources return the same `403` (no resource enumeration).
   - Repositories are created once and injected via `AppDeps` in `backend/src/app.ts` (**BINGO D1**).

2. **Accounts, authentication, sessions, HTTP & CSRF:**
   - Auth mutations (`sign-up`, `sign-in`, `verify-email`, `password-reset/*`, `sign-out`) accept `POST` only; never accept credentials/tokens in `GET` query strings (**BINGO A2**).
   - Server-side e-mail format, lowercase normalization, PK domain allowlist, and case-insensitive uniqueness check (**BINGO C1, C4**).
   - Input length limits enforced on all fields (`password` `10–256`, `email`, `name`, comments, `10 MB` file limit) (**BINGO D2, B4**).
   - Passwords hashed with `argon2id` only (no hardcoded demo password defaults in production code; `db:seed` refuses `NODE_ENV=production` and reads `SEED_DEMO_PASSWORD`). 6-digit codes stored as `HMAC-SHA-256` (`CODE_HMAC_KEY`, 15 min, max 5 attempts, single-use) (**BINGO E2**).
   - Fresh random 32-byte opaque session token issued on every sign-in (stored as `SHA-256`, 30 d sliding / 90 d max), preventing session fixation (**BINGO B3**).
   - Sign-out revokes the session server-side (`revoked_at` in PostgreSQL) and removes the token from client storage; password reset revokes all sessions (**BINGO D5**).
   - Sign-in returns identical `401` for unknown e-mail and wrong password; reset/resend avoid account enumeration (**BINGO B1, C4**).
   - Per-e-mail and per-IP rate limits enforced with `429` + `Retry-After` (**BINGO A4**).
   - HTTPS enforced in production for credentials and API traffic (**BINGO E1**).
   - **Cookie vs Bearer rules (BINGO B2, C2, C3, D3, E3):** The API currently uses `Authorization: Bearer` tokens (`expo-secure-store` on native; restricted `CORS_ORIGINS` on web; note web `localStorage` is exposed to XSS). If cookie-based auth is ever introduced, require CSRF tokens on login/register plus `HttpOnly`, `Secure`, and `SameSite=Lax|Strict`.

3. **Data handling, SQLi, XSS, errors, logging & file uploads:**
   - Parameterized `pg` queries only (`$1, $2, ...`) — zero string concatenation (**BINGO A1**).
   - Query only required columns (never `SELECT *` for user/session data returned to clients); minimize stored PII (no phone numbers) (**BINGO C5**).
   - Never return `password_hash`, raw tokens (except once at session creation), or OTP codes in API responses, UI props, or debug output (**BINGO B5**).
   - Prevent XSS: rely on React/RN escaping; forbid `dangerouslySetInnerHTML`, `eval`, raw HTML rendering, and non-`https://` external URLs (e.g. Teams links) (**BINGO D4**).
   - Return appropriate HTTP codes (`400`, `401`, `403`, `404`, `409`, `422`, `429`) and unified `{ "error": "<code>" }` JSON for matched endpoints (unmatched-route 404s in `backend/src/app.ts` use Fastify's default 404 shape); never leak stack traces or raw SQL errors in production (**BINGO A5, E4**).
   - Log redaction covers passwords, `newPassword`, tokens, `Authorization` headers, and verification codes (**BINGO A3**).
   - Audit-log failed sign-in attempts (without passwords, tokens, or codes) (**BINGO E5**).
   - File imports validate size (`<= 10 MB` per file) and magic bytes (`ZIP`/`OLE2` for `.xlsx`/`.xls`, `%PDF` for `.pdf`), and PDF reader subprocesses enforce a timeout.

4. **Secret hygiene and repository/AI configuration (MANDATORY — never skip):**
   - Check code, configs, and `backend/.env.example` for hardcoded secrets/keys/tokens (placeholders only).
   - Check `.gitignore` and `backend/.gitignore` cover `.env`, `.env.*`, keys, and certificates (`!.env.example` allowed).
   - Check AI instruction files (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`) keep `.env`/secrets protected and require explicit user approval before `git push`.
   - Check `.claude/settings.json`, `.gemini/settings.json`, and `.geminiignore` (and `.cursorignore` if present) protect secrets without accidentally blocking safe placeholder files like `.env.example`.

5. **Security BINGO 25-point quick reference (`A1–E5`):**

| Row | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| **1** | Parameterized SQL (no concat) | Generic `401` (no e-mail enum) | Server-side e-mail validation | Repo DI singleton (`AppDeps`) | HTTPS-only in production |
| **2** | `POST`-only auth mutations | CSRF token (if cookies) | CSRF token on sign-up (if cookies) | Input length limits (`10 MB` files) | `argon2id` / HMAC / SHA-256 hashes |
| **3** | No passwords/tokens in logs | Fresh session token on login | `HttpOnly` (cookies) / SecureStore | `Secure` (cookies) / HTTPS Bearer | `SameSite` (cookies) / CORS |
| **4** | Rate limits (`429` + `Retry-After`) | Password policy (`10–256` chars) | Unique e-mail check on sign-up | XSS escaping / safe URLs | No stack traces in production |
| **5** | Accurate HTTP codes (`400/401/403`) | No password/hash in responses | Minimal DB columns (`no SELECT *`) | Revoke session on sign-out | Audit-log failed logins (no secrets) |

## 4. Rules and pitfalls
- **Never** read real `.env` files, private keys, or tokens during an audit.
- Reading git history (`git log`, `git show`, `git blame`, `git diff`) is allowed if needed to inspect changes.
- Verify the distinction between `401` (unauthenticated) and `403` (unauthorized/foreign resource), and ensure new routes do not bypass global security headers or CORS.
- Distinguish clearly between **N/A (Bearer API)** and **FAIL** for cookie-specific BINGO cells (`B2`, `C2`, `C3`, `D3`, `E3`), while flagging the web `localStorage` XSS trade-off as a hardening note when relevant.

## 5. Required report format (all sections mandatory)
Always output all 4 audit areas and the BINGO status explicitly so nothing can be skipped:

```markdown
### Audit status by area
1. Authorization & default deny: PASS | ISSUE | N/A — <1-line note>
2. Accounts, sessions, HTTP & CSRF: PASS | ISSUE | N/A — <1-line note>
3. Data, SQLi, XSS, errors, logging & uploads: PASS | ISSUE | N/A — <1-line note>
4. Secret hygiene & repo/AI configuration: PASS | ISSUE | N/A — <1-line note>

### Security BINGO summary (A1–E5)
- Checked cells: <list of cells with PASS / ISSUE / N/A-Bearer>
- Complete lines (row/col/diag): <e.g. Row 1, Col A, etc.>

### [REQUIRED CHANGE]
- <file path> [BINGO XX]: <issue and required fix> (or "None")

### [OPTIONAL CHANGE]
- <file path> [BINGO XX]: <hardening suggestion> (or "None")

### [SUMMARY]
PASS | FAIL (<N> required, <M> optional)
```
