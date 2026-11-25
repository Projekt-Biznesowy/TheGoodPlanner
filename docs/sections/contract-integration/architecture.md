# Contract and integration: architecture

## Purpose

Frontend and backend are built in parallel by different people. One agreed contract lets the app run on a mock until each backend feature is ready, and lets each feature switch to the real backend without touching screens (ROADMAP "Rules for working in parallel").

## Client layer

```
screen ──► state provider ──► src/services/<domain>.ts (entry point)
                                   │ exports one implementation of the contract
                                   ├── <domain>-mock.ts        (today)
                                   └── <domain>-http.ts        (after C6 for that domain)
                                            │
                                     shared HTTP client: base URL, session token,
                                     error format → typed result, plan hash header
```

- `auth.ts` → `auth-mock.ts` is the existing example: screens import only `authService` and its types.
- The shared HTTP client is the only place that knows the base URL, attaches the token and maps the error format. Domains do not call `fetch` themselves.
- Results are typed unions (`{ ok: true, ... } | { ok: false, error }`), as `AuthResult` does, so screens handle failures explicitly.

## Phase 0 contract

| Part | Content | Source |
|---|---|---|
| Data model | MVP subset of the Confluence ERD, with names in the language of the backend code | Confluence ERD, ROADMAP |
| Permission matrix | role × action for every MVP action | SCRUM-41 draft |
| Endpoints | method, path, request and response with examples, per domain | domain owners |
| Error format | one shape for all endpoints | this section |
| Fixtures | real PK XLSX plans | plan-import (SCRUM-39) |

The contract's format (for example OpenAPI) and location are chosen in the first step and recorded here.

## Integration order (C6)

login → plan → groups → change notices → push → export. Each switch happens only when both sides of that feature are merged.

## Open questions

- Backend stack and hosting for the demo (the Confluence technology table predates the Expo decision).
- Contract format and whether frontend types are generated from it or written by hand.
- CI provider setup (GitHub Actions is the natural fit for the GitHub repository; to be confirmed by the team).
