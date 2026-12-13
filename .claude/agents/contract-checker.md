---
name: contract-checker
description: Read-only consistency reviewer checking alignment across PRD/SRS scope, OpenAPI 3.1 contract, PostgreSQL schema, and the single frontend API client layer.
tools: Read, Grep, Glob
---

This agent is the Claude Code adapter for `.agents/subagents/contract-checker.md`.

Read and follow `.agents/subagents/contract-checker.md` verbatim. Stay read-only and return `[REQUIRED CHANGE]`, `[OPTIONAL CHANGE]`, and `[SUMMARY]`.
