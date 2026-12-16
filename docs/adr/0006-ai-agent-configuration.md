# 0006 — Version AI-agent configuration and skills with the code

- **Status:** Accepted (the handover-note rule is replaced by [ADR 0011](0011-handover-through-pull-requests.md))
- **Date:** 2026-12-16

## Context

Work is handed between people and AI coding agents. Without written conventions agents repeat past mistakes
(secrets in events, broken decorator imports) and handovers lose context.

## Decision

- `AGENTS.md` is the canonical, agent-agnostic instruction file; `CLAUDE.md` imports it and adds Claude
  specifics.
- Project skills live in `.claude/skills/<name>/SKILL.md`; sub-agents in `.claude/agents/`.
- External skills are installed with [skills.sh](https://skills.sh) (`npx skills add …`) and pinned in the
  committed `skills-lock.json`; `pnpm skills:install` restores them, `pnpm skills:check` detects drift.
- ~~Every multi-session change ends with a handover note in `docs/handover/`.~~ Replaced by ADR 0011:
  handover through the pull request, personal notes git-ignored.

## Consequences

- Positive: consistent behaviour across agents and people; reviewable changes to agent behaviour.
- Negative: instructions must be maintained like code — stale guidance is worse than none.
- Rule: review third-party skills before adding them; they run with the agent's permissions.
