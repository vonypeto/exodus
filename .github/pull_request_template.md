## Summary

<!-- What this changes and why, in two or three sentences. Link the feature: docs/planning/features/NNN-…/spec.md and the acceptance criteria it covers (AC1, AC2…). -->

## Changes

<!-- By area, with paths. -->

## How it was verified

<!-- Exact commands and results, e.g. `pnpm typecheck` 0 errors · `TEST_RETRIES=0 pnpm test` 181 passed, 27 skipped (why) · smoke test on Compose. -->

## Not verified / risks

<!-- Be explicit. "None" only if everything above was run. -->

## Deploy notes

<!-- New env vars or secrets, migrations to run, topics/streams, order of deploys. "None" if none. -->

## Data and indexes

<!-- New collections, tables or indexes; the migration file name; expected size. "None." if none. -->

## Feature flags

<!-- Flags added or changed, their default per environment, who switches them on. "None." if none. -->

## Checklist

- [ ] Acceptance criteria of the story each have a test
- [ ] Docs updated where this change made them untrue (architecture, API, guides, `.env.sample`)
- [ ] New decision recorded as an ADR; new gaps added to the feature's `plan.md` or, if cross-cutting, `docs/planning/backlog.md`
- [ ] UI changes pass the design-system quality bar (or no UI change)
- [ ] Feature status updated in its `spec.md` and `docs/planning/roadmap.md`; `plan.md` maps each acceptance criterion to its test
