---
name: add-api-service
description: Add or integrate a frontend API client layer (contract types, single entry point, mock, HTTP client via http-client.ts, offline cache support, and Jest tests).
---

# Skill: `add-api-service`

## 1. Purpose and when to use
Use this skill when adding a new API domain in the Expo app or switching an existing domain from its mock to the Fastify backend without breaking offline-first behavior or the OpenAPI contract.

## 2. Required context before starting
1. Follow root `AGENTS.md` rules 1–3 (already loaded in context).
2. Read [`docs/sections/contract-integration/AGENTS.md`](../../../docs/sections/contract-integration/AGENTS.md) and [`docs/sections/contract-integration/architecture.md`](../../../docs/sections/contract-integration/architecture.md).
3. Check the relevant endpoints and payloads in [`contract/openapi.yaml`](../../../contract/openapi.yaml) (Plan API; auth/starosta endpoints live in [`backend/README.md`](../../../backend/README.md)) and the shared client [`src/services/http-client.ts`](../../../src/services/http-client.ts).

## 3. Step-by-step procedure
1. **Define the TypeScript contract (`src/services/<domain>-types.ts`):**
   - Mirror request, response, and error code types from `contract/openapi.yaml` (API error format: `{ "error": "<code>" }`).
   - Return typed result objects instead of throwing unhandled exceptions into UI components.
2. **Implement or update the mock (`src/services/<domain>-mock.ts`):**
   - Return copies of data (no shared mutable references) and model realistic business errors (e.g. `403`, `409`, network failure).
3. **Implement the HTTP client (`src/services/<domain>-http.ts`):**
   - Use only [`src/services/http-client.ts`](../../../src/services/http-client.ts) (never raw `fetch`).
   - Pass bearer tokens from `src/services/session-storage.ts`, handle `onUnauthorized` (`401`), `ETag` / `X-Plan-Version` / `X-Plan-Hash`, `304 Not Modified`, and `Retry-After`.
   - Preserve HTTPS enforcement for credentials in production and never log tokens.
4. **Expose a single entry point (`src/services/<domain>.ts`):**
   - Switch between mock and HTTP implementation in one line based on `EXPO_PUBLIC_API_URL`.
   - Ensure no screen, component, or provider in `src/app/`, `src/components/`, or `src/state/` imports `*-mock.ts` or `*-http.ts` directly.
5. **Handle offline storage when applicable:**
   - For plan or offline-readable data, keep a per-user snapshot (`expo-file-system` in native `*.ts`, `localStorage` in `*.web.ts`, following `src/services/plan-cache.ts` / `plan-cache.web.ts`).
   - Store `lastSyncedAt`, `planVersion`, and `planHash`, and clear cached data on permanent account deletion.
6. **Add Jest tests in `src/services/__tests__/`:**
   - Add unit tests for `*-mock.test.ts`, `*-http.test.ts`, and `<domain>.test.ts` (covering `200`, `304`, `401`, `403`, and `network-error` as applicable).
   - **No comments and no docstrings** in Jest test files; each test name is a sentence describing behavior.

## 4. Rules and common pitfalls
- Do not change types in `*-types.ts` independently of `contract/openapi.yaml`.
- On `401` (`unauthorized`), sign the session out safely while keeping the cached offline plan intact.
- Never let a network or server error wipe already cached data.

## 5. Verification checklist (DoD)
- [ ] Consistent 4-file layout exists: `*-types.ts`, `*.ts`, `*-mock.ts`, `*-http.ts`.
- [ ] All HTTP calls go through `src/services/http-client.ts` (no raw `fetch`).
- [ ] `401`, `{ "error": "<code>" }`, and offline cache preservation are handled.
- [ ] Passing: `npx expo lint`, `npx tsc --noEmit`, `npm test`.
