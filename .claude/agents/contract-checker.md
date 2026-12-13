---
name: contract-checker
description: Read-only consistency reviewer checking alignment across PRD/SRS scope, OpenAPI 3.1 contract, PostgreSQL schema, and the single frontend API client layer.
tools: Read, Grep, Glob
---

This agent is the Claude Code adapter for the canonical definition in `.agents/subagents/contract-checker.md`.

Follow `.agents/subagents/contract-checker.md` strictly:
1. Check MVP scope (`AGENTS.md`, `docs/product/prd.md`, `docs/product/srs.md`) and core domain rules (change precedence, role hierarchy, `starosta` `1:1`, personalization isolated from `plan_version`/`plan_hash`).
2. Check consistency with `contract/openapi.yaml`, `backend/migrations/*.sql`, and `docs/database/AGENTS.md` (26 tables, 19 enums including `0009_semester_calendar.sql`).
3. Check `src/` ↔ `backend/` separation and the single frontend API client layer (`src/services/<domain>.ts` via `http-client.ts`).
4. Return `[REQUIRED CHANGE]`, `[OPTIONAL CHANGE]`, and `[SUMMARY]`.
