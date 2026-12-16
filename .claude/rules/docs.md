---
paths:
  - "docs/**"
  - "AGENTS.md"
---

# Docs work

Layout: `docs/README.md`. Terms: `docs/glossary.md`.

- One fact in one place; link to it instead of copying (a `design.md` links `docs/api`, it does not copy it).
- Feature folders (`docs/planning/features/NNN-*/`) keep every template section. `spec.md` says what and why
  (Given / When / Then criteria, no technology); `plan.md` maps every criterion to a test; `design.md` holds
  the contracts and the UI. Change the status in `spec.md` and `roadmap.md` together.
- A gap that belongs to one feature goes in that feature's `plan.md`; only cross-cutting gaps go in
  `docs/planning/backlog.md`.
- No dated status or "today we…" notes in `docs/`, because they went stale and duplicated the pull request
  (ADR 0011). Status goes in the pull request.
- `AGENTS.md` is loaded in every session: keep it short and move detail into `docs/`.
- Run `pnpm docs:check`. It does not check Mermaid: read each changed diagram and quote its labels.
- Before merging, ask the `docs-reviewer` sub-agent for a review; give it the changed files, not your
  conclusions.
