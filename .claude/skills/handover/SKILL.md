---
name: handover
description: Write a handover note and bring Exodus documentation up to date at the end of a work session or before passing work to another person or agent. Use when the user says "handover", "wrap up", "document what we did", "end of day", or when a multi-step change is finished.
---

# Handover

## 1. Gather facts (don't guess)

- `git status`, `git log --oneline main..HEAD`, `git diff --stat main...HEAD`
- Test/typecheck results you actually ran (`pnpm typecheck`, `TEST_RETRIES=0 pnpm test`), with counts.
- Open questions, TODOs, anything skipped or not verified.

## 2. Write `docs/handover/YYYY-MM-DD-<topic>.md` from `docs/handover/TEMPLATE.md`

Sections: Summary · What changed (by area, with paths) · How to verify (exact commands) · Decisions
(link ADRs) · Known issues / risks · Next steps (ordered) · Environment notes (env vars, migrations to run).
State what was **not** verified as plainly as what was.

## 3. Keep docs in sync

| If you changed… | Update |
|---|---|
| Architecture, service boundaries, data flow | `docs/architecture/*.md` diagrams |
| A significant decision (tech, pattern, trade-off) | New ADR `docs/adr/NNNN-title.md` from `0000-template.md` |
| Endpoints or payloads | `docs/api/<service>.md` |
| Config keys | `.env.sample` + `docs/guides/getting-started.md` |
| Commands / workflow | `AGENTS.md` (keep it short) and `README.md` |
| Story status | The epic in `docs/planning/epics/` and `docs/planning/roadmap.md` |
| Docker, Helm, deploy scripts | `docs/guides/getting-started.md`, `docs/guides/deploy-aws.md` |
| Migrations | mention them under "Environment notes" in the handover |

## 4. Finish

- Link the new handover note from `docs/handover/README.md` (newest first).
- Summarise to the user in 3–5 lines with the note's path. Do not commit or push unless asked.
