# 0011 — Hand work over through pull requests; keep personal notes out of git

- **Status:** Accepted (replaces the handover-note rule of [ADR 0006](0006-ai-agent-configuration.md))
- **Date:** 2026-12-16

## Context

ADR 0006 asked for a dated handover note in `docs/handover/` after every multi-session change. With several
people and agents working in parallel, those notes pile up, describe a state that is gone a few days later,
and duplicate what the pull request, the epics and the ADRs already say. Personal session notes of people
and agents ended up in shared docs.

## Decision

- `docs/` holds only lasting knowledge: architecture, ADRs, guides, runbooks, API reference and planning
  (feature specs and plans, roadmap, [backlog](../planning/backlog.md)).
- A handover is the **pull request**: its [template](../../.github/pull_request_template.md) carries what
  changed, how it was verified, what is not verified and the deploy notes. Gaps go to the backlog or an epic,
  decisions to an ADR.
- Personal notes and agent session notes live in `.notes/`; personal agent instructions in
  `CLAUDE.local.md`. Both are git-ignored.
- The rules are in [guides/handover.md](../guides/handover.md); the `handover` skill follows them.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep dated handover notes in `docs/` | Go stale, multiply with team size, duplicate PRs |
| Handover notes in a wiki | A second place to keep in sync; not reviewed with the code |

## Consequences

- Positive: one place per kind of information; reviewers see verification next to the diff.
- Negative: work that is never pushed has no shared handover — push a draft PR early.
- Follow-ups: none.
