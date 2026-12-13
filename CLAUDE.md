@AGENTS.md

## Claude Code

- Each `docs/sections/<section>/CLAUDE.md` imports that section's `AGENTS.md`. It loads the first time you read a file in that folder, so open the section's `AGENTS.md` before planning work in it.
- Jira and Confluence are read through the Atlassian MCP server (`mcp__plugin_data_atlassian__*`). If its tools are missing, ask the user to connect it with `/mcp` or to paste the ticket. Its write tools (create, edit, transition, comment, update page) are used only on an explicit request in the current conversation.
- Check what is loaded with `/memory` and `/context`.
- Reusable skills live in `.agents/skills/<name>/SKILL.md`. Subagent adapters live in `.claude/agents/` (synced with canonical definitions in `.agents/subagents/`: `security-auditor`, `contract-checker`, `ui-standards-reviewer`, `test-verifier`).
