---
paths:
  - "apps/{auth,account,report,migration}/**"
  - "packages/**"
---

# Backend work (services and packages)

The rules in `AGENTS.md` apply. This file says where the detail lives.

- Find the feature's spec and plan first (`project-planning` skill); API and event contracts go in its
  `design.md` before the code.
- Layout, naming, errors, logging: `docs/guides/coding-standards.md`. New entity or endpoint: `nestjs-feature` skill.
- Aggregates, events, projections, async events: `event-sourcing` skill.
- Schema, index or backfill: `database-migration` skill. Every new query needs a matching index and migration
  (`docs/guides/repository-filtering-and-scaling.md`).
- `import type` in decorated constructors (AGENTS rule 6), because a plain import broke the Rollup bundle
  (`docs/runbooks/troubleshooting.md`).
- Async-event handlers return on errors that can never succeed, because a handler that keeps throwing is
  retried forever and its consumer stalls (troubleshooting).
- Tests: failing test first; unit with in-memory fakes, integration through `setupFixture()`
  (`docs/guides/testing.md`). Validate with `TEST_RETRIES=0`, because retries can hide flaky failures such as
  the body-parser `400` (troubleshooting).
- Before handing off: `pnpm typecheck`, `pnpm lint`, the touched tests, then the `validate-change` skill.
