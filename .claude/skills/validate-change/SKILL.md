---
name: validate-change
description: Validate a change like a full team before calling it done - builder self-check, an independent code-reviewer sub-agent that sees the code not the conclusions, a QA pass with real-run proof, at least two review rounds, and an honest report of what is unverified. Use after implementing anything in Exodus, before saying "done", before committing or opening a PR, and whenever the user asks to validate, verify or check work.
---

# Validate a change (builder → independent reviewer → QA)

Full rules: `docs/guides/validation.md`. Never report success from assumption.

## 1. Builder self-check

```bash
pnpm typecheck
pnpm lint
pnpm docs:check                                 # links, feature folders, AC → test paths
TEST_RETRIES=0 pnpm test <touched spec files>   # only what you touched while iterating
pnpm test:web                                   # when apps/web changed (Jest skips it)
```

Re-read your own diff (`git diff`) once. Every new behaviour has a test that failed before the change.

## 2. Independent review (round 1)

Start the `code-reviewer` sub-agent with:
- the diff range or file list,
- what the change **must do** (requirements), and the riskiest areas,
- **not** your conclusions or "I think it works".

For auth, tokens, filters built from user input, migrations or anything deleting data, ask explicitly for
an attacker's review: inputs that slip past validation and other paths the data takes (logs, error
bodies, events).

## 3. Fix, then review again

- Each must-fix: failing test first, then the fix.
- Run round 2 with the same brief plus "previous findings: … (fixed)". Stop when a round finds nothing
  new; at least two rounds for anything that ships.
- The same kind of finding twice → stop patching, re-plan the design.

## 4. QA with real-run proof

Pick the proofs that match the change (table in `docs/guides/validation.md`):
- full `TEST_RETRIES=0 pnpm test --maxWorkers=2` once (retries would hide flaky failures),
- repository changes: contract suite on in-memory, MongoDB **and** PostgreSQL (enable the PGlite fixture in a
  temporary copy of the skipped spec, run with `NODE_OPTIONS=--experimental-vm-modules`, delete the copy),
- bootstrap/DI/build changes: `pnpm nx build @exodus/<svc>`, boot `dist/<svc>/main.js`, call `/health` and a
  real route,
- web changes: `pnpm test:web` (not part of `pnpm test`), `pnpm nx build @exodus/web`, then the page in a
  browser against running services, with its feature flag on and off, keyboard only and at 375px wide,
- cross-service flows, Docker/Helm changes: `pnpm docker:up` (or `pnpm deploy:k8s:test <svc>`) then `pnpm test:e2e`
  (with `ADMIN_PASSWORD`, `REPORT_URL`, `WEB_URL` for the backoffice checks),
- docs: Mermaid diagrams still render.

## 5. Report

```
Validated:   typecheck 0 · lint 0 · tests <passed>/<total> (<skipped> skipped: why)
Proof:       <what ran for real, with results>
Review:      <n> rounds by code-reviewer; fixed: <…>; remaining: <none | …>
Unverified:  <what was not run and why>
```

## Gotchas

- A test that passes only on retry is a failure to investigate; retries can hide flaky failures such as the
  body-parser `400` (`docs/runbooks/troubleshooting.md`), so validate with `TEST_RETRIES=0`.
- PostgreSQL specs are `describe.skip` while MongoDB is active: a green `pnpm test` says nothing about
  Postgres until the PGlite copy has run.
- Decorator metadata and bundling bugs pass every unit test and show only when the built bundle boots
  (troubleshooting: Rollup and DI rows).
- `pnpm test` does not run the web tests; run `pnpm test:web` for any `apps/web` change.
