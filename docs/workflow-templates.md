# Workflow templates — TheGoodPlanner

Templates extracted from [`AGENTS.md`](../AGENTS.md) so the root rule file stays lean in every session.

## Todo file format (`docs/sections/<section>/<section>_todo.md`)

```markdown
# <section> todo

Epic: SCRUM-N <title> · Archive: [`history.md`](./history.md).

## Current state
Ticket in progress: SCRUM-N · Branch: feat/SCRUM-N-... · Next step: SCRUM-N.2

## Steps
### SCRUM-N <ticket title>
- [ ] SCRUM-N.1 <one deliverable>
  - Files: <paths it creates or changes>
  - Done when: <a check that can be verified in a minute: a test, a screen state, a command output>
  - Depends on: <step ids or "none">

## Open questions
- [ ] <question> (who decides, where it is tracked: Jira key or Confluence page)

## Handoff log
### YYYY-MM-DD · SCRUM-N.1
- Done: ...
- Next conversation needs to know: ...
- Fragile / not covered: ...
```

### Todo hygiene rules
- A step fits one conversation: one deliverable, usually one commit, at most a few files.
- Steps reference Jira acceptance criteria; never invent scope the ticket does not contain. Work found along the way goes to `## Open questions` as a proposed new ticket.
- Never delete a ticked step or a handoff entry: keep recent active work in `<section>_todo.md` (target `< 15 KB`) and move completed/merged tickets and older handoffs verbatim into `docs/sections/<section>/history.md`. Strike outdated active lines through (`~~...~~`) with the date and reason rather than silently erasing them.
- Keep `## Current state` concise and free of struck-through history so `.agents/hooks/session-start.mjs` injects clean context.

## Pull request template

Title: `SCRUM-N <type>: <ticket summary>` · Base: `main`

```markdown
## Summary
<what changes for the user, 1–3 sentences>

Jira: https://projektbiznesowy.atlassian.net/browse/SCRUM-N

## Changes
- <one line per commit or area>

## How to test
1. <steps on a phone or in the browser, with the demo account to use>

## Checklist
- [ ] `npx expo lint`, `npx tsc --noEmit`, `npm test` pass (and backend DoD if backend changed)
- [ ] acceptance criteria from the ticket checked
- [ ] light and dark mode checked
- [ ] section todo file updated
```
