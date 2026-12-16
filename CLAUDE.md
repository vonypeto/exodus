# CLAUDE.md

@AGENTS.md

## Claude Code specifics

- **Skills** (`.claude/skills/`, loaded on demand):
  - `project-planning` — find or write the feature's spec (acceptance criteria) in `docs/planning/features/` first.
  - `exodus-architecture` — orientation: where things live and how services talk.
  - `nestjs-feature` — add a feature module with Mongo + Postgres repositories, tokens and tests.
  - `event-sourcing` — add aggregate commands/events and projection handlers safely.
  - `database-migration` — create a timestamped Mongo/Postgres migration (`<unix-timestamp>-<name>.ts`).
  - `clean-code-review` — review a change against SOLID, DRY, clean code and security rules.
  - `validate-change` — builder self-check → `code-reviewer` sub-agent → QA with real-run proof
    (`docs/guides/validation.md`); run it before saying work is done and report what is unverified.
  - `handover` — at the end of a session: draft the PR description, move lasting facts into `docs/`, keep
    personal notes in the git-ignored `.notes/` (`docs/guides/handover.md`).
  - External (skills.sh, pinned in `skills-lock.json`), for `apps/web`: `vercel-react-best-practices`
    (React performance), `frontend-design` (visual direction), `shadcn` (components); also `skill-creator`,
    `find-skills`.
- **Sub-agents** (`.claude/agents/`): `code-reviewer` (independent review of a diff),
  `docs-writer` (updates docs/ADRs/planning from a change and drafts the PR description).
- **Permissions** (`.claude/settings.json`): common read-only and test commands are pre-allowed;
  reading `.env` secrets, `*.pem`/`*.key` files and `git push` are denied.
- Work happens on a feature branch. End every multi-step session with the `handover` skill.
