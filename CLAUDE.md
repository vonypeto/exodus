# CLAUDE.md

@AGENTS.md

## Claude Code specifics

- **Skills** (`.claude/skills/`, loaded on demand):
  - `exodus-architecture` — orientation: where things live and how services talk.
  - `nestjs-feature` — add a feature module with Mongo + Postgres repositories, tokens and tests.
  - `event-sourcing` — add aggregate commands/events and projection handlers safely.
  - `database-migration` — create a timestamped Mongo/Postgres migration (Opexa convention).
  - `clean-code-review` — review a change against SOLID, DRY, clean code and security rules.
  - `handover` — write a handover note and keep `docs/` in sync at the end of a session.
- **Sub-agents** (`.claude/agents/`): `code-reviewer` (independent review of a diff),
  `docs-writer` (updates docs/ADRs/handover from a change).
- **Permissions** (`.claude/settings.json`): common read-only and test commands are pre-allowed;
  reading `.env*` secrets files is denied.
- Work happens on a feature branch; never push or open a PR unless asked.
- End every multi-step session with the `handover` skill.
