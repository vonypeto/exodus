---
name: handover
description: Hand Exodus work over at the end of a session or before passing it to another person or agent — fill the pull request description, move lasting facts into docs/ (ADRs, guides, backlog, feature status) and keep personal notes in the git-ignored .notes/. Use when the user says "handover", "wrap up", "document what we did", "end of day", or when a multi-step change is finished.
---

# Handover

Rules: [docs/guides/handover.md](../../../docs/guides/handover.md). Never create dated status files in `docs/`.

## 1. Gather facts (don't guess)

- `git status`, `git log --oneline main..HEAD`, `git diff --stat main...HEAD`
- Results you actually ran (`pnpm typecheck`, `pnpm lint`, `pnpm docs:check`, `TEST_RETRIES=0 pnpm test`,
  `pnpm test:web`, smoke test), with counts.
- What was skipped or not verified.

## 2. Pull request description

Draft it from `.github/pull_request_template.md`: Summary (link the story) · Changes · How it was verified ·
Not verified / risks · Deploy notes (env vars, migrations, deploy order) · Data and indexes · Feature flags.
Show it to the user; open or update
the PR only when they ask.

## 3. Move lasting facts into docs/

| If the work… | Update |
|---|---|
| Changed architecture, service boundaries, data flow | `docs/architecture/*.md` diagrams |
| Made a significant decision | New ADR `docs/adr/NNNN-title.md` from `0000-template.md` |
| Changed endpoints or payloads | `docs/api/<service>.md` |
| Added config keys | `.env.sample` + `docs/guides/getting-started.md` |
| Changed commands / workflow | `AGENTS.md` (keep it short) and `README.md` |
| Moved a feature | Its `spec.md` status and `plan.md` tasks in `docs/planning/features/`, and `docs/planning/roadmap.md` |
| Found a gap it did not fix | The feature's `plan.md` (Risks and follow-ups), or a row in `docs/planning/backlog.md` if cross-cutting |
| Changed Docker, Helm, deploy scripts | `docs/guides/getting-started.md`, `docs/guides/environments.md` |

## 4. Personal notes

Session details only useful to you or the agent go in `.notes/<topic>.md` (git-ignored). Never secrets.

## 5. Finish

Summarise to the user in 3–5 lines. Do not commit or push unless asked.

## Gotchas

- A gap for one feature goes in that feature's `plan.md` (Risks and follow-ups); only cross-cutting gaps go
  in `docs/planning/backlog.md`.
- No dated status or handover files in `docs/`: they went stale and duplicated the pull request (ADR 0011).
- The next person trusts *Not verified*: list everything that was not run, not only what failed.
