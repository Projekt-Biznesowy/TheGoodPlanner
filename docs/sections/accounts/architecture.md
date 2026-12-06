# Accounts and roles: architecture

## Purpose

Users sign in with their own account and get one of four roles. Each role can see and change only what the permission matrix allows, and the API rejects everything else (SCRUM-36).

## Current state (frontend, on the mock)

```
screens (index, sign-up, verify-email, group-choice)
   │ useRequest (busy / failed), useCountdown (resend cooldown)
   ▼
SessionProvider (src/state/session.tsx) ◄── useNetworkStatus (offline / online)
   │ ── createSessionLifecycle (src/state/session-lifecycle.ts)
   │ ── loadSession / saveSession / clearSession
   │    (session-storage.ts: expo-secure-store, session-storage.web.ts: localStorage)
   ▼
authService (src/services/auth.ts) ──► auth-mock.ts   (later: HTTP client)
   │  └─ isMockAuth / isDemoSignInAvailable (gates "KONTA DEMO")
   │  └─ auth-rules.ts (EMAIL_DOMAIN_ROLES, roleForEmail, 6-digit code validators)
   ▼
routeAccessFor / homeFor (src/state/home-route.ts) ──► <Stack.Protected> in src/app/_layout.tsx
```

- **Contract `AuthService` (`src/services/auth-types.ts`, updated in SCRUM-54):**
  - Methods: `signIn`, optional `signInDemo?`, `signUp`, `verifyEmail`, `resendCode`, `signOut`, `getCurrentUser`, `requestPasswordReset`, `confirmPasswordReset`, `saveGroupChoice`.
  - Sign-up (`SignUpInput` has no `role` field): `signUp` returns `{ ok: true, status: 'pending-verification', email, role, expiresInSeconds, resendAfterSeconds }` without issuing a session; errors are `'unsupported-domain' | 'email-taken' | 'invalid-input'`.
  - Verification and password reset (`VerificationPurpose = 'email-verify' | 'password-reset'`): `verifyEmail` returns `VerifyEmailResult` (issues `AuthSession` on success), `requestPasswordReset` and `resendCode` return `CodeDispatchResult` (`'invalid-input' | 'resend-cooldown'` with `retryAfterSeconds`), and `confirmPasswordReset` revokes active tokens and returns `ConfirmPasswordResetResult`. Code confirmation errors (`CodeVerifyError`) are `'invalid-code' | 'code-expired' | 'code-blocked' | 'invalid-input'`.
  - Sign-in & "who am I": `signIn` returns `SignInResult` (with `AuthResult` kept as a backward-compatible alias); `SignInError` is `'invalid-credentials' | 'unverified' | 'too-many-attempts' | 'invalid-input'`. `getCurrentUser(token)` returns `{ ok: true, user }` or `{ ok: false, error: 'unauthorized' }`.
  - **Team note on `src/services/auth-types.ts` (SCRUM-54):** `AuthUser`, `UserRole`, and `AuthSession` remain backward-compatible so existing domain modules (`group-changes`, `group-messages`, `notifications`, `room-proposals`, `account`, `settings`, `session-storage*`, `home-route`) keep compiling unchanged. Callers of `signUp` now receive pending verification instead of an immediate session, `signInDemo` is optional and mock-only, and SCRUM-52 / C6 HTTP integration will align final backend endpoint paths and payload fields with these types.
- **Domain-derived roles (`src/data/auth-rules.ts`):** `EMAIL_DOMAIN_ROLES` maps `student.pk.edu.pl` -> `student`, `doktorant.pk.edu.pl` -> `student`, `pk.edu.pl` -> `lecturer`. `roleForEmail(email)` rejects non-PK and look-alike domains; `sign-up.tsx` shows `"Kierunek i rocznik"` only when `roleForEmail` resolves to `student` and never lets the user choose a role. (Note: backend `backend/src/accounts/email-domains.ts` from SCRUM-42.4 does not yet include `doktorant.pk.edu.pl`; align in SCRUM-52 / C6.)
- **Verification & reset UX (`src/app/verify-email.tsx`, `src/app/index.tsx`):** Both flows use 6-digit codes (`VERIFICATION_CODE_LENGTH = 6`, 15-minute TTL / `CODE_TTL_SECONDS = 900`, 60 s resend cooldown / `RESEND_COOLDOWN_SECONDS = 60` via `useCountdown`, and a 5-attempt lockout / `MAX_CODE_ATTEMPTS = 5` returning `code-blocked`). `/verify-email` sits inside `<Stack.Protected guard={access.auth}>` and signs the user in via `signInWithSession`, routing new students to `/group-choice`.
- **Mock-only demo gate (`src/services/auth.ts`):** `isMockAuth()` and `isDemoSignInAvailable()` return `false` whenever `EXPO_PUBLIC_API_URL` is configured or `authService.signInDemo` is omitted. `SessionProvider` exposes `demoSignInAvailable` so `index.tsx` hides the `"KONTA DEMO"` box and demo buttons in backend builds.
- **`UserRole` and routing:** `student`, `starosta`, `lecturer`, `admin`. Home per role: student and starosta → `/student/plan` (starosta also gets `/starosta`), lecturer → `/lecturer`, admin → `/admin`. A student or starosta without groups goes to `/group-choice` first.
- **Offline-first session, 401 handling, and reconnect `"who am I"` (`src/state/session-lifecycle.ts`):**
  - On startup, a stored session restores from secure storage without flashing the login screen; when offline, the restored session stays active.
  - When starting online with a stored token or returning online (`offline` -> `online` via `useNetworkStatus`), `createSessionLifecycle` calls `authService.getCurrentUser(token)`: a 200 updates `user` in storage only if fields changed, stale in-flight responses are discarded via generation/sequence counters, and transient network errors preserve the stored session.
  - Any 401 / `unauthorized` result clears only auth session storage (`clearSession()`, returning to `/` via `<Stack.Protected>`) and sets a one-shot `sessionExpired` banner on `index.tsx`, while leaving stored plan, personalization, and preferences (`planStorageService`, `ScheduleProvider`, `PlanPersonalizationProvider`, `PreferencesProvider`) intact on the device.

## Target (backend, SCRUM-41 and SCRUM-42)

Decisions already on Confluence (quality attributes); the SCRUM-41 findings (2026-11-24) recommend the values below, pending team acceptance:

| Concern | Decision | Why |
|---|---|---|
| Login | own accounts, e-mail + password; no eHMS, USOS or Entra ID in the MVP (Entra ID is a later upgrade) | no dependency on university systems or PK IT approval; USOS API access is not open |
| Verification | one-time code sent to a PK e-mail, required before the first session | proves membership of PK |
| Role source | server-side domain table: `student.pk.edu.pl` and `doktorant.pk.edu.pl` → student, `pk.edu.pl` → lecturer; starosta and admin only from admin-made role assignments | no manual approval for the common case; the client never chooses the role |
| Session | server-side opaque token (only its hash stored), 30 days sliding, 90-day cap | instant revocation of a session or role |
| Admin | first admin seeded from environment variables, further admins by role assignment | breaks the bootstrap loop and keeps per-person accountability |
| Authorization | built (SCRUM-53): the pure module `backend/src/auth/permissions.ts` decides role and resource ownership with default deny; the guard enforces it; the matrix is in [`permissions.md`](permissions.md) and the threats in [`security.md`](security.md) | a lecturer cannot change another lecturer's classes |
| Passwords | salted bcrypt or argon2 hashes | SCRUM-42 acceptance criteria |
| Abuse | attempt limiting, generic error message | SCRUM-42 acceptance criteria |

The JWT versus server session conflict is closed by the SCRUM-41 POC in favor of the server session, because only it revokes a session and a removed role on the next request (`spikes/SCRUM-41-auth/research.md`, section 3).


## Password hashing

Passwords are hashed with argon2id (`backend/src/accounts/password.ts`, constant `ARGON2_PARAMS`): memory 19456 KiB (19 MiB), 2 iterations, parallelism 1. The salt is random per hash and the encoded string carries the parameters, so they can be raised later and old hashes still verify.

- Source: [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), Argon2id section. It lists equally strong minimums that trade RAM for CPU: m=46 MiB t=1, m=19 MiB t=2, m=12 MiB t=3, m=9 MiB t=4, m=7 MiB t=5 (all p=1).
- Why m=19 MiB, t=2: it is the single minimum OWASP names in its summary and the common default. It avoids the 46 MiB peak when several sign-ins hash in parallel. The lower-memory settings are equally valid and only trade RAM for CPU; there is no measured reason to deviate.
- `verifyPassword` fails closed on purpose: a malformed stored hash returns false instead of throwing, so sign-in cannot tell a malformed hash from a wrong password.

## Route access (backend guard)

- Every route declares its access in `config.access`: `'public'`, a non-empty list of roles (`student`, `starosta`, `lecturer`, `admin`) or `{ action, resource? }` (below). An `onRoute` hook rejects a route without a valid declaration when it is added, and a request-time check denies (500 `internal`) any route that still reaches the guard without one.
- `registerGuard` (`backend/src/auth/guard.ts`) must be called before any route is added: a route added before it is not checked at registration, only denied at request time. Only the not-found handler and the CORS `onRoute` marker and plugin come before it.
- The only unguarded path is the 404 handler. It is a custom `setNotFoundHandler` (it keeps the query string out of the reply and the log); it is unguarded on purpose and must only answer 404.
- A protected request reads the session store, then the principal with its active assignments (one database query), then applies `effectiveRole`; with the Postgres session store it is two queries. The role is never cached, so revoking an assignment applies on the next request.
- 401 `unauthorized` covers a missing, malformed or unknown token, a deleted account and an unverified account; 403 `forbidden` means a valid account with the wrong role.
- Action routes: `config.access` can also be `{ action, resource? }`, where `action` is an id from the permission matrix (`permissions.md`). The check runs in two phases.
  - Phase 1, `onRequest`: authenticate, set `request.principal`, then look up the matrix cell for the caller's role. `deny` is 403, `allow` passes, `allow-if-owner` waits for phase 2. An action id outside the matrix is denied for every role (it still registers, with a warning in the log).
  - Phase 2, `preHandler` (so after schema validation) fails closed on an action route: a missing principal or a `deny` cell is 403 `forbidden` (phase 1 should already have answered), `allow` passes, and only `allow-if-owner` runs the loader. The guard calls `resource(request)`, builds the caller and asks `can(caller, action, resource)`. The loader is never called without a valid token, for a role whose cell is `deny`, or for input that failed validation.
- Loader contract: `(request) => Promise<Resource | undefined>`. It returns the facts about the thing being touched (for example `{ class: { lecturerId } }`) and never decides anything. `undefined`, or an error with `statusCode` 404, means the resource does not exist. Any other error with a `statusCode` in 400-499 (for example 410 or 400 for a deleted or odd row) is answered the same way as not found; only its status and error code are logged, at debug level. Errors with a 5xx status or no status go to the normal error handler (500).
- Same 403 for not found: a resource that does not exist, one that belongs to someone else and one the caller may not touch all answer `403 {"error":"forbidden"}`, so the answer does not reveal which ids exist. The handler is not called.
- A route whose action has any `allow-if-owner` cell and no loader fails at start. A forgotten check cannot leave a route open.
- Caller facts: `registerGuard` takes `callerFacts(principal) => Promise<Partial<Omit<Caller, 'userId' | 'role'>>>`, exposed as `AppDeps.callerFacts`. Facts that need a database (`lecturerId`, group scope, `hasChosenGroups`) come from here, in one place. The default returns `{}`, so until a domain ticket supplies them ownership checks that need those facts deny. Since SCRUM-55 an app built with `roleAssignments` uses the starosta scope loader (`scopeGroupIds`); `lecturerId` and `hasChosenGroups` still have no loader. `userId` and `role` always come from the principal and cannot be overridden by facts.
- Hook order: route-level `onRequest`, `preParsing` and `preValidation` hooks, and any global `preHandler` registered before the guard, run before the ownership check, so they must not read or change resource data.
- Hardening: only own `action` and `resource` properties count, and `onRoute` replaces the route's `config.access` with a frozen copy, so changing the original object after registration does not change a decision.

## Sign-in attempt limit

`createAttemptLimiter` (`backend/src/accounts/attempt-limiter.ts`) is a pure module with an injected clock. `POST /auth/sign-in` calls it after the schema check and before any database or argon2 work.

- Per e-mail: 5 failed attempts in a sliding 15 minutes, keyed by `normalizeEmail` (trim, lower case), also for strings that are not PK addresses and for accounts that do not exist. Five tolerates typos; the window keeps a guessing attacker to about 480 guesses per day per e-mail.
- Per IP (`request.ip`): 50 failed attempts in the same window. It is higher because a campus NAT or eduroam address is shared by many students; it still stops one machine from spraying many e-mails (about 200 tries an hour).
- Over the limit the answer is 429 `{"error":"too-many-attempts"}` with `Retry-After` (seconds until the oldest counted failure leaves the window), even with the right password. The body is the same for known and unknown e-mails, and no argon2 verify runs, so rejection is cheap. Blocked attempts are not counted, so hammering does not extend the block.
- An attempt is reserved before the password is checked, so parallel requests cannot all slip under the limit. A 200 clears the e-mail counter and gives back its IP slot; a 403 `unverified` (right password, nothing was guessed) and a 5xx give back both slots. The IP counter is not cleared by a success, otherwise an attacker with one valid account could reset it. A 400 `invalid-input` never reaches the limiter.
- Accepted MVP risks: anyone can lock out a known e-mail on purpose with 5 bad passwords, and renew it every 15 minutes. A softer measure (CAPTCHA or an e-mail code instead of a hard block) is for later. The IP limit does not stop distributed spraying (botnet, IPv6 /64 pools; later: key IPv6 by /64); only the e-mail limit does.
- Store: two maps in server memory; expired keys are swept lazily, at most once a minute, on the next attempt, and a key holds at most its limit in timestamps. The number of keys has no hard cap; it is bounded only by the failures inside one window. The counters are lost on restart and are per instance, so with several instances the real limits multiply by the instance count; the MVP runs one. Moving to Postgres or Redis means a new implementation of the same interface. `request.ip` is the socket address; behind a reverse proxy it needs `trustProxy`, otherwise all users share one IP counter.

## Accounts schema (SCRUM-42, SCRUM-49)

- `backend/migrations/0002_accounts.sql` and `0004_users_schema_completion.sql`:
  - `app_user`: stores lowercase `email` (`CHECK (email = lower(email))` + unique index on `lower(email)`), `$argon2id$` `password_hash`, `base_role` (`student` | `lecturer`, preserved for `SCRUM-42` and `SCRUM-50` compatibility), and `email_verified_at`.
  - `role_assignment`: stores active/historical `starosta` and `admin` grants. Since `0008` (SCRUM-55) a starosta row points to one dean group through `student_group_id` instead of the old text `scope`, and a revoked row records `revoked_by` and `revoked_at` (see "Starosta role endpoints (SCRUM-55)").
  - `email_domain_role`: stores allowed PK domains (`student.pk.edu.pl` → `student`, `doktorant.pk.edu.pl` → `student`, `pk.edu.pl` → `lecturer`). `POST /auth/sign-up`, `POST /auth/sign-in`, and `seed:admin` resolve base roles from this table via `AccountsRepo.findDomainRole(domain)` (`backend/src/accounts/email-domains.ts` handles syntax/normalization only).
  - `email_verification`: stores 32-byte `bytea` `code_hash` (matching `session.token_hash`), `purpose` (`email_verify` | `password_reset`), `attempts`, `max_attempts` (`5`), `expires_at`, and `used_at` ahead of the verification/password-reset endpoints (`SCRUM-52`).
- Dev/test seeding (`npm --prefix backend run db:seed`) refuses `NODE_ENV=production` and uses `SEED_DEMO_PASSWORD` to idempotently create one verified demo account per role (`student`, `starosta`, `lecturer`, `admin`); production bootstrap uses `npm --prefix backend run seed:admin`.

## Session table

`backend/migrations/0003_session.sql`, used by `backend/src/session/pg-session-store.ts`. SCRUM-49 also lists this table; it was written under SCRUM-42 because the store cannot be tested without it.

- Only a hash of the token is stored, so a leaked database does not hand out usable sessions. SHA-256 is enough here, unlike for passwords: the token is 32 random bytes, so there is nothing to guess and no need for a slow hash, and the lookup runs on every request.
- `token_hash` is `bytea` of exactly 32 bytes. This stops a token stored as text by mistake; it cannot tell a raw 32-byte token from its hash.
- `expires_at` holds the current sliding expiry. The 90-day cap is computed from `created_at` by the store, not by a database constraint, because the store takes an injected clock in tests and day intervals on `timestamptz` depend on the time zone setting.
- `revoked_at` marks a signed-out session instead of deleting the row. Nothing removes old rows yet.
- The expiry slides at most once a day, so most requests only read. The price is that `last_used_at` is accurate to a day, and a session can end up to a day earlier than 30 days after its true last use.
- The store compares times with its own clock, never with the database `now()`, so tests can move time.
- An admin signs another user out through `POST /admin/users/:id/sign-out`, not through a parameter of `sign-out-all`, so a self-service endpoint never acts on someone else. The path is not in the ticket's endpoint list and still needs the contract approval.
- Sources: [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) (expiry and server-side invalidation).

## Data (Confluence ERD)

- `uzytkownik`: e-mail (PK domain), account type, theme preference; no phone number (meeting 28.10).
- `przypisanie_roli`: role with a scope (year or group), who assigned it, active flag. MVP uses ADMIN, STAROSTA (group or year) and PROWADZACY; the other ERD roles are out of MVP.
- `prowadzacy`: a lecturer from the import, linked to an account after registration. This link is what makes ownership checks on classes possible.

## Security headers

An `onSend` hook in `buildApp` (`backend/src/app.ts`) sets five headers on every response, from one constant. No plugin: the set is five fixed strings for a JSON-only API, and `@fastify/helmet` would add a dependency and defaults aimed at HTML pages.

- Why `onSend`: it runs for every reply sent through `reply.send`, including those from the guard's `onRequest` hook (401, 403), route handlers and the error handler (500, 400, 413, 429, 503) and the 404 handler. `security-headers.test.ts` checks 200, 401, 403, 404, 400, 413, 500 and 503; the Fastify docs do not state this behavior, so the test is the proof. A hook on `onRequest` would be skipped when an earlier hook replies.
- Exception handled separately: Fastify answers a malformed URL (`/%zz`) and an over-long path parameter before routing, with no route context, so no hook runs for them (checked on Fastify 5.12.8: `onSend` did not fire). A `frameworkErrors` handler in `buildApp` answers them as `400 {"error":"invalid-input"}`, never echoing the URL, and calls the same `applySecurityHeaders` function directly.
- Route overrides win: each header is set only when the reply does not have it yet (`reply.hasHeader`), so a route that deliberately sets its own `Cache-Control` (for example a future public, cacheable endpoint) keeps it, and the other defaults still apply.
- `X-Content-Type-Options: nosniff`: a browser must not guess a type for a JSON body and run it as script or HTML.
- `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`: the API serves no page, so nothing may load or be framed if a response is ever rendered. This does not protect the web app; its own CSP belongs to wherever the web build is hosted (open question in the todo file).
- `Referrer-Policy: no-referrer`: URLs carry ids (and later may carry more), so they are never sent onward.
- `Strict-Transport-Security: max-age=31536000`: one year, the usual floor for HSTS. No `includeSubDomains` and no `preload`, because they commit sibling hosts and are hard to undo, and nothing here needs them yet. Browsers ignore HSTS over plain HTTP, so local development over `http://127.0.0.1` is unaffected and the header only takes effect behind the TLS terminator in production.
- `Cache-Control: no-store`: responses hold session-bound or personal data, so no browser or proxy may keep them.
- Sources: [OWASP HTTP Headers Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers.html) (all five), [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) (security headers on API responses, including `Cache-Control: no-store`, `nosniff` and the CSP `frame-ancestors`).

## CORS

Only the web build of the app is a browser client; the phone app sends no `Origin` header and CORS never applies to it. The browser's same-origin policy blocks a page from reading responses of another origin unless the server opts in with `Access-Control-Allow-Origin`. CORS relaxes that block; it does not authenticate anyone, and a non-browser client ignores it.

- Allowed origins come from `CORS_ORIGINS` (comma-separated, `scheme://host[:port]`, no path). `loadConfig` refuses `*`, any wildcard and anything that is not a bare http(s) origin, so a typo stops the server at start; when an entry only differs in form (`HTTP://LOCALHOST:8081`, `http://localhost:80`) the error names the normalized origin. `server.ts` logs the allowed origins at start and warns when the list is empty. Empty or unset means no origin is allowed and the CORS plugin is not registered at all.
- No wildcard: `*` would let any site a logged-in student visits call the API from the student's browser. An exact list keeps that to our own web build. The `origin` option is a function that returns the request origin only when it is on the list and `false` otherwise (also for `null` and a missing `Origin`). For an unlisted origin the plugin then adds no CORS header at all and does not answer the preflight; the request falls through to the plugin's `OPTIONS *` route, which replies 404 without touching data. The plugin adds `Vary: Origin` so a cache never serves one origin's reply to another.
- No credentials mode: `Access-Control-Allow-Credentials` is never sent. Tokens travel in the `Authorization` header that the app attaches itself, not in cookies, so the browser has no ambient credential to send with a forged cross-site request. Enabling credentials would also make a wildcard origin invalid.
- Allowed request headers are `Authorization` and `Content-Type`; allowed methods are GET, POST, PUT, PATCH and DELETE. Preflight replies carry `Access-Control-Max-Age: 600` (browsers cap it, Chrome at 7200). `Retry-After` is exposed so the web app can read the sign-in 429 delay.
- Preflight versus the guard: a browser sends the preflight `OPTIONS` without the `Authorization` header, so the guard would answer 401 and the real request would never be sent. `@fastify/cors` (11.x, for Fastify 5) answers the preflight in its own `onRequest` hook, which is registered before the guard's hook, and ends the request there with 204. The preflight therefore never reaches a handler.
- The plugin also registers an `OPTIONS *` route so Fastify accepts the method, and the guard's `onRoute` hook rejects any route without an access declaration. A small `onRoute` hook registered just before the guard's marks exactly that route (`OPTIONS`, url `*`, hidden from the schema as the plugin registers it) as `public`. A user-defined `OPTIONS *` route is not hidden, so it still fails registration without an access declaration (tested). It matches nothing else, so no real route becomes public; that route's handler only runs for an `OPTIONS` request that the plugin did not answer (for example one without `Origin`), and then it replies 400 or 404 without touching data.
- The security headers of the previous section come from `onSend`, so they are present on preflight replies too (`cors.test.ts` checks it).
- Sources: [MDN, Cross-Origin Resource Sharing](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) (preflight, `Vary: Origin`, credentials versus wildcard), [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) (restrict allowed origins), [`@fastify/cors`](https://github.com/fastify/fastify-cors).

## Logging

A log is read by more people and kept longer than the database, so a secret that reaches it is out of our control. Rule: never log request bodies or headers wholesale. Log chosen fields (method, url, status, a stable error code) and nothing that carries user input.

- Request serializer: `buildApp` replaces Fastify's `req` serializer. A request is logged as method, path (the query string is cut off), host and remote address. Headers and the body are never part of it. The default 404 line (`Route GET:/x?token=... not found`) echoes the raw url, so `buildApp` also sets a custom not-found handler that replies with the same status and body shape without the query string.
- Order matters: pino runs serializers first and redaction second. Redact paths under `req` and `err` could therefore never match (the serializers have already dropped those fields) and are not listed.
- Redaction: the censor is `[Redacted]`. The keys `body`, `password`, `password_hash`, `passwordHash`, `token`, `sessionToken`, `authorization` and `cookie` are redacted at the top level of a log object and one and two levels deep (`key`, `*.key`, `*.*.key`). `authorization` and `cookie` inside `headers` are also redacted at the top level, one and two levels deep (for example `ctx.request.headers.authorization`). Keys are case-sensitive and paths stop at depth 2, so a secret under another name or deeper is not caught: code must never log headers or bodies wholesale.
- Error serializer: the `err` field is replaced by a serializer that keeps the error class, the scrubbed message and stack, a string `code` and a numeric `statusCode`. It follows `cause` up to 3 levels and the first 5 items of an `AggregateError`, each scrubbed the same way, so a pg error wrapped in another error still shows its message and code (`23505`). Every other property is dropped, so a careless error that carries `body` or `headers` cannot leak through them. A thrown string is scrubbed; any other non-Error value logs only its type and the text `non-Error value thrown`.
- Text scrub: message and stack are scrubbed for `Bearer <token>`, argon2 hashes and `key: value` or `key=value` pairs whose key is `password`, `password_hash`, `passwordHash`, `token`, `authorization` or `cookie`, matched only at a word start (`statusCode=503` is kept). `code` is deliberately not a key, because it also names harmless error codes; SCRUM-52 adds specific names such as `verification_code` when its code fields exist. The scrub is a safety net for a message built from `JSON.stringify` of a request, not a license to put input in messages: new code must not interpolate request data into error messages.
- Tested in `backend/test/log-redaction.test.ts` with the logger writing to a captured stream: a full run (sign-up, failed and successful sign-in, `GET /auth/me`, sign-out, a test-only route that throws an error carrying the body and headers, a test-only route that logs headers, body and secret fields carelessly) leaves no password, token, `Authorization` value, cookie or password hash in the output at `info`, `debug` and `trace`. Further tests check that the careless log call is redacted by the redact paths alone, that a pg-like cause keeps its message and code, that a thrown plain object logs only its type, that `statusCode=503` and `code: FST_ERR_VALIDATION` survive the scrub, and that a query string on a 404 path and on `/health` never reaches the log. Removing the redact list alone fails the redaction tests, and removing the error serializer alone fails the error tests.
- One-time codes (SCRUM-52) do not exist yet. When SCRUM-52 adds code fields, it must add them to the redact list and to this test, and its e-mail transport must not write codes to the log.
- Source: [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) (data to exclude: passwords, access tokens, session identifiers), [pino redaction](https://github.com/pinojs/pino/blob/main/docs/redaction.md).

## Open questions

- ~~Is `doktorant.pk.edu.pl` mapped to `student`,~~ and does `doktorant.admin.pk.edu.pl` exist? (`doktorant.pk.edu.pl` → `student` is seeded in `email_domain_role` under `SCRUM-49`; `doktorant.admin.pk.edu.pl` remains unconfirmed, team, `research.md` section 2)
- Can PK IT register an Entra ID app and allow user consent, for the later login upgrade? (PK IT; research.md section 1)
- How are `pk.edu.pl` lecturers linked to an imported lecturer record, and who fixes a failed link? (team; permission matrix assumptions)
- Are 30 days sliding with a 90-day cap and a `localStorage` token on web acceptable? (team; research.md section 3)

## Starosta role in the app (SCRUM-75)

- `role-assignments` contract (`src/services/role-assignments*.ts`) with a mock on `src/services/mock-directory.ts`; `effectiveRole` in `src/data/role-assignments.ts` mirrors the backend rule (admin before starosta before the base role). The auth mock reads the role from the assignments, so a grant or revoke applies on the next sign-in or session restore. The admin panel (`src/app/admin/index.tsx`, `useStarostaRoles`) lists the groups, grants with validation and revokes after confirmation.

## Starosta role endpoints (SCRUM-55)

An admin lists, assigns and revokes starostas through the API. The app still runs on its mock (SCRUM-75); C6 switches it. Decisions were made by the user on 2026-12-06 and are recorded in `scrum-55-brief.md`; the reasons are summarized here.

### Schema change (`backend/migrations/0008_starosta_assignment_scope.sql`)

- `role_assignment.student_group_id` (uuid, FK `student_group`, `ON DELETE RESTRICT`) replaces the text `scope`, which is dropped. Why: a dean group code such as `GL1` repeats in every cohort, so a text scope cannot say which group it means and the database cannot check it. A foreign key also makes deleting a group that still has a starosta row fail instead of leaving a dangling scope.
- CHECK `role_assignment_group_chk`: a `starosta` row has a group, an `admin` row has none.
- `revoked_by` (FK `app_user`, `ON DELETE RESTRICT`) and `revoked_at`. CHECK `role_assignment_revoked_chk`: both are NULL on an active row and both are set on an inactive one. Why: revoking keeps the row (`active = false`), so the history shows who ended a role and when, just as `assigned_by` and `created_at` show who gave it. `assigned_by` stays nullable, because `seed:admin` and `db:seed` have no assigner.
- The old unique index `role_assignment_active_key (user_id, role, scope)` is replaced by three partial unique indexes on active rows: `role_assignment_active_admin_key (user_id)` for admins, `role_assignment_active_starosta_user_key (user_id)` (one group per starosta) and `role_assignment_active_starosta_group_key (student_group_id)` (one starosta per group). Why in the database: two admins assigning at the same moment both pass any check in code; only a unique index makes one of them fail. Revoked rows are outside the indexes, so they block nothing. The same indexes serve the lookups by user and by group.
- Legacy rows on up: inactive rows are deleted (no truthful revoker exists for them); an active starosta row whose text scope matches exactly one `DEAN` group code gets that group, every other starosta row is deleted; among rows that would break the new uniqueness only the oldest is kept (it may delete more than needed, open question in the todo file; dev data only). Down writes the group code back into `scope` and restores the old index. Running down and up again deletes revoked rows, because up treats every inactive row as legacy.
- Number `0008`, because SCRUM-52 owns `0007`. A database that applied `0008` before `0007` arrives fails `checkOrder` and needs `db:reset`.
- `db:seed` creates the demo dean group `GL1` (WIiM, Informatyka, cohort 2026/2027 semester 3, the same keys as `db:seed-plan`) and makes `starosta.demo@student.pk.edu.pl` its starosta.

### Endpoints (`backend/src/accounts/role-assignment-routes.ts`)

All three declare `access: { action: 'assign-starosta' }`, so only the guard decides who may call them (the matrix cell is `allow` for `admin` only); handlers contain no role check. `buildApp` registers them only when `deps.roleAssignments` is given (`server.ts` gives it). `assignedBy` and `revokedBy` come from the session principal, never from the body. Dates are ISO strings. There is no response schema, so a new repository field would be sent as is.

| Method & path | Request | Success |
|---|---|---|
| `GET /admin/starostas` | none | `200 { groups: [{ groupId, cohortId, deanGroup, starosta: { userId, email, assignedBy, assignedByEmail, assignedAt } \| null }] }`, every `DEAN` group of every cohort, ordered by code then cohort |
| `POST /admin/starostas` | `{ email, deanGroup }` (`email` 1–254, `deanGroup` 1–64 characters) | `201` the group object above with the new starosta |
| `DELETE /admin/starostas/:deanGroup` | URL-encoded code, 1–64 characters | `200 { groupId, cohortId, deanGroup, userId, revokedBy, revokedAt }` |

Refusals are `{ error: <id> }`, plus `otherGroup` for `already-starosta` when it is known (not after a race caught by the index):

| Status | Id | When |
|---|---|---|
| 400 | `invalid-input` | missing, empty, non-string or too long field. Extra body fields (`assignedBy`, `role`) are stripped by Fastify's Ajv (`removeAdditional`), not rejected, and have no effect |
| 401 | `unauthorized` | no, unknown or expired token (guard) |
| 403 | `forbidden` | a student, starosta or lecturer (guard) |
| 404 | `no-account` | assign: no account with that e-mail (trimmed, any letter case) |
| 404 | `unknown-group` | no group with that code, or a blank code |
| 404 | `no-active-starosta` | revoke: the group has no active starosta |
| 422 | `target-is-admin` | assign: the target holds an active `admin` role, the calling admin included |
| 422 | `not-verified-student` | assign: the target's base role is `lecturer`, or the account is not verified |
| 422 | `not-dean-group` | the code names only non-`DEAN` groups (for example a lab group) |
| 422 | `ambiguous-group` | the code names `DEAN` groups in more than one cohort |
| 409 | `group-taken` | the group already has an active starosta |
| 409 | `already-starosta` | the student is the active starosta of another group |

- 403 means only "you, the caller, may not"; a wrong target is a 4xx that is not 403, so the client can tell the two apart. 404 is a missing thing, 422 an existing thing that does not qualify, 409 a conflict with the current state.
- Why `target-is-admin`: the effective role puts `admin` before `starosta`, so a starosta row for an admin would give no starosta rights while still occupying the group. The check runs before `not-verified-student`, so an admin with base role `lecturer` also gets `target-is-admin`. It is not serialized against a concurrent grant of `admin`; admins come only from `seed:admin`, so the race is theoretical. A starosta later made admin keeps the starosta row.
- Assign runs in one transaction: the target row is read `FOR SHARE` together with the admin check, the code is resolved, the group and the student are checked, then the row is inserted. A unique violation from a concurrent assignment is mapped by index name to `group-taken` or `already-starosta`, so a race gives the same answer as the sequential check. Five queries plus `BEGIN` and `COMMIT`, only on an admin action.
- Revoke resolves the code and runs one `UPDATE ... SET active = false, revoked_by, revoked_at = now()`. It does not end the user's sessions: the role is read on every request, so the next request of the former starosta already has the base role (AC3).
- No group membership is required: a verified student and an existing dean group are enough, because group choice has no backend yet (open question in the todo file).
- Codes are trimmed but case-sensitive (`gl1` gives `unknown-group`). The group lookup filters `student_group.code`, which has no index of its own (the unique key starts with `cohort_id`); fine for a few thousand groups.

### Caller facts for a starosta

`createStarostaCallerFacts(repo)` is the guard's `callerFacts` when the app is built with `roleAssignments` and no explicit `callerFacts`. It runs only in the guard's `preHandler` for an `allow-if-owner` cell, so other routes pay nothing. For a `starosta` it runs one query (`activeStarostaGroupIds`, served by the partial index on `user_id`) and returns `{ scopeGroupIds: <active group ids>, scopeCohortIds: [] }`; for every other role it returns `{}` with no query.

- `scopeCohortIds` is always empty: a starosta is scoped to one group. Filling it with the group's cohort would let a GL1 starosta act on GL2 of the same cohort and break AC1. A cohort-wide starosta (permission matrix assumption 2) has no assignment form yet.
- The scope is not part of the principal lookup in `accounts-repo.ts`, which would add a `student_group` join to every authenticated request. Role and scope come from two queries, so a revoke between them leaves the role `starosta` with an empty scope, which denies (fail closed).
- No production starosta endpoint exists yet; AC1 and AC3 are proved on a test-only route declaring `propose-room-change`.

### Contract note: differences from `src/services/role-assignments-types.ts` (for C6)

The app contract was written for the mock (SCRUM-75) before these endpoints existed. C6 must apply these differences when `role-assignments.ts` switches to HTTP; the contract is not changed here.

- The `admin: RoleAdmin` argument is not sent: the caller comes from the bearer token. `listStarostas` → `GET /admin/starostas`, `assign` → `POST /admin/starostas`, `revoke(deanGroup)` → `DELETE /admin/starostas/:deanGroup` with the code URL-encoded.
- The list is wrapped in `{ groups }`. A row has `groupId`, `cohortId` and `deanGroup` and no `info` line (`"Informatyka, rok 2 · 62 osoby"`); the server has no field-of-study name or group size in this response.
- `starosta` is `{ userId, email, assignedBy, assignedByEmail, assignedAt }`, not `StarostaHolder { userId, name, email }`: accounts have no name, so the panel shows the e-mail. `assignedBy`, `assignedByEmail` and `assignedAt` are new (AC4).
- `assign` answers `201` with the group object, without `info`. `revoke` answers the revoked assignment `{ groupId, cohortId, deanGroup, userId, revokedBy, revokedAt }`, not a `StarostaRow`; the client sets the row's `starosta` to `null` or reloads the list.
- Error ids: `no-account`, `group-taken` and `already-starosta` (with `otherGroup`) match `AssignError`. New ids that `AssignError` and `assignErrorMessage` lack: `not-verified-student`, `target-is-admin`, `unknown-group`, `not-dean-group`, `ambiguous-group`, `no-active-starosta`, plus the generic `invalid-input`, `unauthorized` and `forbidden`. Mock ids the server never sends: `not-allowed` (now 403 `forbidden`), `invalid-email` (the server checks only length, an invalid address gives `no-account`), `not-student` (now `not-verified-student`, decided from the account, not from the e-mail domain), `other-group` (no membership is required, see above) and `not-found` (now `unknown-group` or `no-active-starosta`).
- Order of checks differs: the mock rejects a non-student domain before looking up the account; the server looks up the account first, so a `pk.edu.pl` address without an account gives `no-account`, not a student error.
- A code shared by dean groups of several cohorts can be neither assigned nor revoked (`422 ambiguous-group`). The chosen follow-up direction is an optional `groupId` on assign and revoke, with the 422 telling the client to send it (open question in the todo file).
