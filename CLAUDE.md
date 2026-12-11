@AGENTS.md

## Claude Code mapping
- `test-verifier`, `reviewer`, `sec-auditor` are Claude Code subagents (~/.claude/agents).
- Skills like `polyglot-verify`, `fullstack-feature` live in ~/.claude/skills (`rust-cli-check` → use `polyglot-verify`).
- "swarm" / parallel authors = parallel subagents (use worktree isolation when they edit overlapping files).
