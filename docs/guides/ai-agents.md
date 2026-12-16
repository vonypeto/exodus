# Working with AI agents

## Files and what they do

| File | Read by | Purpose |
|---|---|---|
| `AGENTS.md` | Claude Code, Codex, Cursor, Copilot, Gemini… | Canonical rules, commands, definition of done (keep short) |
| `CLAUDE.md` | Claude Code | Imports `AGENTS.md` + lists skills and sub-agents |
| `.claude/settings.json` | Claude Code | Pre-allowed safe commands; denies reading secrets, `git push` and `git commit --no-verify` / `-n` |
| `.claude/hooks/protect-generated.mjs` | Claude Code (PreToolUse on Edit, Write, MultiEdit, NotebookEdit) | Blocks hand edits to generated or pinned files: `apps/web/src/route-tree.gen.ts`, `pnpm-lock.yaml`, `skills-lock.json` and the third-party skills it pins |
| `.claude/skills/<name>/SKILL.md` | Claude Code (auto), any agent (by path) | Step-by-step procedures (project and external skills) |
| `.claude/rules/*.md` | Claude Code | Short rules loaded only when matching files are read (`paths:` globs) |
| `.claude/agents/*.md` | Claude Code | Sub-agents: `code-reviewer`, `docs-reviewer`, `docs-writer` |
| `skills-lock.json` | `npx skills` | Pins external skills installed from skills.sh |

## Project skills

| Skill | Use when |
|---|---|
| `project-planning` | Starting any change: the feature's spec (acceptance criteria), plan and design in `docs/planning/features/` |
| `exodus-architecture` | Orienting before a multi-file change |
| `nestjs-feature` | Adding an entity/endpoint with Mongo + Postgres repositories |
| `event-sourcing` | Changing aggregates, events, projections, async events |
| `database-migration` | Any schema/index/backfill change |
| `clean-code-review` | Reviewing or refactoring for SOLID/DRY/clean code |
| `validate-change` | Before saying "done": review rounds + real-run proof (`docs/guides/validation.md`) |
| `handover` | Ending a session or passing work on: PR description, lasting facts into `docs/`, notes in `.notes/` |

## External skills with skills.sh

[skills.sh](https://skills.sh) is Vercel's open directory of agent skills; the `skills` CLI installs them per
project and records them in `skills-lock.json` (commit it).

```bash
npx skills find nestjs                                   # search the directory
npx skills add anthropics/skills --skill skill-creator -a claude-code --copy -y
pnpm skills:install                                      # restore pinned skills after cloning
pnpm skills:check                                        # CI: exits 1 if upstream changed or files drifted
npx skills remove <name>
```

Best practices:

- **Review before installing** — a skill runs with the agent's permissions. Prefer well-known sources
  (`anthropics/skills`, `vercel-labs/*`) and read the `SKILL.md` you add.
- Install **per project** (default) so the team shares the same set; use `--copy` so Windows checkouts
  don't depend on symlinks.
- Pin with the lockfile; update deliberately with `npx skills update` in its own PR.
- Set `DISABLE_TELEMETRY=1` in CI.

Installed here (pinned in `skills-lock.json`), reviewed on 2026-12-16:

| Skill | Source | Review notes |
|---|---|---|
| `skill-creator` | `anthropics/skills` | Instructions + optional Python eval scripts. `run_eval.py`/`run_loop.py`/`improve_description.py` call `claude -p` (uses your Claude Code login and usage); the eval viewer stops whatever process holds its local port. Nothing runs unless you start an eval. |
| `find-skills` | `vercel-labs/skills` | Instructions only. Its "install globally with `-y`" step conflicts with our policy — install per project and review first. |
| `vercel-react-best-practices` | `vercel-labs/agent-skills` | Instructions only: React performance rules (re-renders, data fetching, bundle size) for `apps/web`. Skip its Next.js-only rules (no server components here). |
| `frontend-design` | `anthropics/skills` | Instructions only: visual direction for new screens, so the UI does not look templated. |
| `shadcn` | `shadcn-ui/ui` | Docs and rules for shadcn/ui components (`src/components/ui`). `scripts/showcase-coverage.mjs` only reads local files. Its allowed tools run `npx shadcn@latest`, which downloads the CLI: review what it would change. |

Frontend work uses these three; see [frontend.md](frontend.md#agent-skills-for-frontend-work).

## Writing a skill

A skill lives in `.claude/skills/<kebab-name>/SKILL.md` with frontmatter `name` and `description`.

- **Description:** what it does, then the phrases that should trigger it ("Use when … or when asked to …").
  The agent decides to load it from the description alone.
- **Inputs first:** what the skill needs before it starts (a feature folder, a diff range, a driver).
- **Numbered steps** with exact commands and file paths. Mark the hard stops ("stop if …") and the points
  where a person must approve before going on.
- **`## Gotchas`:** the mistakes that really happened here, each with its source (troubleshooting, an ADR,
  a review). Add one when a new failure shows up.
- **Helpers beside `SKILL.md`** (`scripts/`, `references/`) instead of long prose; link docs instead of
  copying them.
- Procedures live in skills; `AGENTS.md` only names them.
- Third-party skills are pinned in `skills-lock.json` and not edited here.
- Keep it true: when a convention changes, update the skill in the same pull request.

## Session workflow

Agents follow the [feature workflow](feature-workflow.md): spec, design, build, review, QA, pull request,
with the roles and briefs described there. Work on a feature branch; use `exodus-architecture` before bigger
changes; end with the `handover` skill. Commit/push only when asked.

## AI peer review

| Where | What |
|---|---|
| Locally | Sub-agents [`code-reviewer`](../../.claude/agents/code-reviewer.md) (code) and [`docs-reviewer`](../../.claude/agents/docs-reviewer.md) (docs, above all feature folders). Give them the changed files or the PR number, not your conclusions. |
| Locally and in `ci.yaml` | `pnpm docs:check` (`tools/docs/check-docs.mjs`): links resolve, feature folders have every section, statuses match the roadmap, every acceptance criterion has a row in the plan's test table. `ci.yaml` is manual-only for now (Run workflow). |
| On GitHub | [`ai-review.yaml`](../../.github/workflows/ai-review.yaml) runs the docs check from the base branch against the PR's files, then both reviewers, and posts one review comment. It never runs the PR's own code. It needs the `ANTHROPIC_API_KEY` repository secret and is manual-only (Run workflow with the PR number) until its `pull_request` trigger is uncommented. |
