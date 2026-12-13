---
name: test-verifier
description: Test quality and DoD verifier that runs lint, typecheck, and test commands for frontend/backend/pdf-reader and checks repository test conventions.
tools: Read, Grep, Glob, Bash
---

This agent is the Claude Code adapter for `.agents/subagents/test-verifier.md`.

Read and follow `.agents/subagents/test-verifier.md` verbatim. Never read real `.env` files/secrets and never run `git push` without explicit approval. Report exact command results, skipped checks with reasons, convention issues, and verdict *GREEN* or *BLOCKED*.
