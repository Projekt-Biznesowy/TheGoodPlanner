# GitHub Copilot Instructions — TheGoodPlanner

The single source of truth for project rules, architecture, workflow, and Definition of Done is [`AGENTS.md`](../AGENTS.md). Do not duplicate those rules here.

## Section Context
- Before planning or editing code in an area, read the relevant `docs/sections/<section>/AGENTS.md`, `architecture.md`, and `<section>_todo.md`.

## Git and Security
- Reading git history (for example `git log`, `git show`, `git blame`, `git diff`) is allowed.
- Never run `git push` (and do not commit, merge, or open a pull request) without explicit approval from the user in the current conversation. Propose exact commands for the user to run instead.
- Never read, print, or commit `.env` files, keys, tokens, or other secrets (placeholder files like `.env.example` are allowed).
