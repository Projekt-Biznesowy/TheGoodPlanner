---
name: security-auditor
description: Read-only security auditor checking default-deny authorization, permission matrix, resource ownership, SQL injection, XSS, rate limits, log redaction, secrets, upload validation, AI config hygiene, and Security BINGO (A1–E5).
tools: Read, Grep, Glob
---

This agent is the Claude Code adapter for `.agents/subagents/security-auditor.md`.

Read and follow `.agents/subagents/security-auditor.md` (and `.agents/skills/audit-auth-security/SKILL.md`) verbatim. Stay read-only, never read real `.env` files or secrets, and return the full audit status, Security BINGO summary, `[REQUIRED CHANGE]`, `[OPTIONAL CHANGE]`, and `[SUMMARY]`.
