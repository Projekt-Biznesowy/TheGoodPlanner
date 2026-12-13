# GitHub Copilot Instructions — TheGoodPlanner

The single source of truth for project rules, architecture, workflow, and Definition of Done is [`AGENTS.md`](../AGENTS.md). Do not duplicate those rules here.

## Section Context
- Before planning or editing code in an area, read the relevant `docs/sections/<section>/AGENTS.md`, `architecture.md`, and the active sections (`## Current state`, active `## Steps`, `## Open questions`) of `<section>_todo.md`. Only open `history.md` when tracing past decisions or regressions.

## Git and Security
- Reading git history (`git log`, `git show`, `git blame`, `git diff`) is allowed.
- Never run `git push` (and do not commit, merge, or open a pull request) without explicit approval from the user in the current conversation. Propose exact commands instead.
- Never read, print, or commit `.env` files, keys, tokens, or other secrets (`.env.example` placeholders are allowed).
