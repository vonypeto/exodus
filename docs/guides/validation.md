# Validation: how we prove a change works

"It compiles" and "the tests I wrote pass" are not proof. Every change that ships is validated like a
small team would validate it: a **builder**, an **independent reviewer** and a **QA** pass, repeated until
the reviewer finds nothing new. This applies to humans and AI agents alike.

## The loop

```mermaid
flowchart LR
    P["Plan<br/>goal, approach, how it is checked"] --> B["Build<br/>failing test first"]
    B --> S["Builder self-check<br/>typecheck, lint, touched tests"]
    S --> R["Independent review<br/>reads code, not the builder's summary"]
    R -->|findings| F["Fix<br/>failing test first per must-fix"]
    F --> S
    R -->|nothing new| Q["QA<br/>full suite, real-run proof"]
    Q -->|fails| F
    Q --> D["Report<br/>what was validated, by whom, what is unverified"]
```

1. **Plan.** For anything beyond a one-line fix, write the goal, the approach and *how it will be checked*
   before building (the feature's acceptance criteria in `docs/planning/features/`, or the PR body).
2. **Build test-first.** Write the failing test, watch it fail for the right reason, then make it pass.
3. **Builder self-check.** `pnpm typecheck`, `pnpm lint`, `pnpm docs:check`, and the tests of the files you
   touched (`pnpm test:web` for `apps/web`). Re-read your own diff once, as a stranger would.
4. **Independent review.** A second reviewer (a person, or the `code-reviewer` sub-agent) gets the diff or
   file list and *what the change must do*, never the builder's conclusions. Findings must be checked in
   the code, not inferred from the diff. Security-sensitive changes (auth, tokens, filters built from user
   input, anything deleting data) get a review with an explicit attacker's view: inputs that slip past
   validation (case, encodings, empty values, huge values) and other paths the same data takes (logs,
   error bodies, events).
5. **Fix.** Every must-fix gets a failing test first. Iterate: another review round after fixes.
   **At least two rounds** for anything that ships; stop when a round finds nothing new.
6. **QA.** Full `pnpm test` once at the end, plus proof on a real run (see below). Re-run the signal that
   started the work (the failing request, the slow query, the bug report) and show it is gone.
7. **Report.** Say what was validated, how, by whom, how many review rounds, and what is still unverified.

## Proof on a real run

Unit tests prove the logic; they do not prove the wiring. Before calling work done:

| Change | Proof |
|---|---|
| HTTP endpoint | Integration spec in `apps/<svc>/tests/app/` through the real Nest pipeline (pipes, guards, global filter) |
| Repository / filter / pagination | The contract suite passes on **every** implementation: in-memory, MongoDB, and PostgreSQL (enable the PGlite fixture once locally even while Postgres is inactive) |
| Migration | Migration specs apply `up` and `down` on a real mongod / PGlite |
| Bootstrap, DI, build config | `pnpm nx build @exodus/<svc>` then boot `dist/<svc>/main.js` and call `/health` and one real route (decorator metadata and bundling bugs only show here) |
| Event flow | Run the stack (`pnpm infra:up`) and follow one event from command to read model and consumer |
| Screen (`apps/web`) | `pnpm test:web` and `pnpm nx build @exodus/web` pass; then open the page in a browser against running services (`pnpm docker:up`, or the dev services and `pnpm nx dev @exodus/web`) and walk every state with its feature flag on and off, keyboard only, and at 375px wide ([quality bar](../ui/design-system.md#quality-bar)) |

If a proof cannot be run (no Docker, no credentials), the report says so explicitly: "not run end to end".

## Rules

- **Evidence before claims.** Cite `file:line`, a command and its output, or a test name. Mark guesses
  "(hypothesis)" and anything not checked "(unverified)". Never report success from assumption.
- **Diagnose, don't guess.** Reproduce a bug, find the root cause, then fix it. Before proposing a fix from
  past data, check git history for behaviour changes in that window.
- **Same failure twice → stop and re-plan** ([feature workflow](feature-workflow.md#stop-and-re-plan)).
- **Fix the class, not the instance.** After a bug, search for the same mistake elsewhere and make it
  impossible (a type, a contract test, a lint rule).
- **Never weaken a check to pass.** Don't skip, loosen or delete a test, a guard or a lint rule to get green.
- **Keep branches current.** Merge `origin/main` (never rebase a shared branch) before the final review
  and re-run the touched tests.
- **Small changes.** One job per PR, ideally under ~400 changed lines, so a reviewer can actually read it.
- **Gentle on fragile machines.** On a small laptop/WSL: run the touched test files during work, the full
  suite once at the end (`--maxWorkers=2`), and heavy runs in the background or on a test server.

## Report template

```
Validated:   <what> — typecheck 0 errors · lint 0 errors · tests <passed>/<total> (<skipped> skipped: why)
Proof:       <real run: bundle boot / contract on Mongo+PG / HTTP calls, with results>
Review:      <n> rounds by <reviewer>; findings fixed: <list>; remaining: <none | list>
Unverified:  <what was not run and why>
```

## With AI agents

- The `validate-change` skill (`.claude/skills/validate-change/`) runs this loop.
- Roles (builder, reviewer, QA) and what each brief must say: [feature workflow](feature-workflow.md#roles).

Run the suite with retries off when validating (`TEST_RETRIES=0 pnpm test`): a test that only passes on retry is a
failure to investigate, not a pass. On real infrastructure, `pnpm test:e2e` (see `tools/e2e/smoke.sh`) is the proof.
