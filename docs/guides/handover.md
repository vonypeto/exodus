# Handover and notes: what goes where

`docs/` holds knowledge that stays true until the code changes: architecture, decisions, guides, runbooks,
API reference and planning. Work-in-progress status ("what I did today", "next I will…") goes stale in days,
so it does not live here.

| Information | Where | Who reads it |
|---|---|---|
| What a change does, how it was verified, what is not verified, migrations / env vars | The **pull request** description ([template](../../.github/pull_request_template.md)) | Reviewers, the next person on the area |
| Work to do: features, acceptance criteria, known gaps | [`docs/planning/`](../planning/README.md): feature folders, [backlog](../planning/backlog.md) (or the team's issue tracker) | Everyone |
| A decision and its trade-offs | An ADR in [`docs/adr/`](../adr/) | Everyone, later |
| How the system works / how to run it | `docs/architecture`, `docs/guides`, `docs/runbooks`, `docs/api` | Everyone |
| Personal scratch notes, session logs, agent memory | `.notes/` (git-ignored) | Only you / your agent |
| Personal agent instructions | `CLAUDE.local.md` (git-ignored) | Only your agent |

## Handing work over

Before someone else (a person or an agent) continues your work:

1. **Push the branch** and open a draft pull request; fill in every section of the template, including
   *Not verified* — the next person trusts what is written there.
2. **Move lasting facts out of the PR**: a new decision → ADR; new config → `.env.sample` and
   getting-started; a gap you found but did not fix → the feature's `plan.md` (Risks and follow-ups), or the
   [backlog](../planning/backlog.md) if it is cross-cutting.
3. **Update the feature status** in its `spec.md` and in [roadmap.md](../planning/roadmap.md).
4. Anything only useful to you stays in `.notes/`.

A merged PR is the history: `git log` and the PR list replace dated handover files.

## Personal notes

- `.notes/` and `CLAUDE.local.md` are in `.gitignore`: never commit them, never put secrets in them either
  (they are plain files on your disk).
- Agents may keep session notes in `.notes/<topic>.md`; anything another person needs goes into the PR or
  `docs/` instead.
