# Feature workflow: from request to production

How one request becomes a feature that is switched on in production. The steps are the default path, not a
fixed process: for a small change (a one-line fix, a docs edit) skip the steps that add nothing, and reorder
them when that helps. Steps marked *optional* apply only when the change needs them. Never skip what the
Stop column says, or review and QA for anything that ships. Terms: [glossary](../glossary.md).

```mermaid
flowchart TD
    R["Request"] --> S["1. Spec<br/>acceptance criteria"]
    S -->|"open questions"| S
    S --> D["2. Design<br/>contracts and UI"]
    D --> B["3. Backend<br/>contract first"]
    B --> F["4. Frontend<br/>against the contract (optional)"]
    F --> C["5. Builder self-check"]
    C --> V["6. Independent review"]
    V -->|"findings"| C
    V --> Q["7. QA real run"]
    Q -->|"fails"| C
    Q --> P["8. Pull request"]
    P --> M["9. Merge"]
    M --> E["10. Deploy"]
    E --> O["11. Flag switch-on (optional)"]
    O --> X["12. Status done"]
    V -.->|"same failure twice"| D
```

## Steps

| # | Step | Uses | Stop |
|---|---|---|---|
| 1 | **Spec.** Find the feature in the roadmap or start a folder; write stories and acceptance criteria (what and why) | `project-planning` skill, [planning/README.md](../planning/README.md), `spec.md` | Open `[NEEDS CLARIFICATION]` → ask, don't guess. A new spec is shown to the person who asked before going on |
| 2 | **Design.** Approach, files, each criterion mapped to a test; API and event contracts; UI screens and states. For a screen, a mockup artifact is made, approved and saved in `docs/ui/features/NNN-name/` (optional for small changes) | `plan.md`, `design.md`, [design system](../ui/design-system.md), [mockups](../ui/README.md), an ADR for a lasting decision | [Definition of ready](../planning/README.md#definition-of-ready) not met → don't build |
| 3 | **Backend, contract first.** Build to the contracts in `design.md`, failing test first. A contract that has to change is changed in `design.md` first | `nestjs-feature`, `event-sourcing`, `database-migration` skills, [coding standards](coding-standards.md), [testing](testing.md) | |
| 4 | **Frontend** (optional). Build against the contract, behind a feature flag when users should not see it yet | [frontend guide](frontend.md), [design system](../ui/design-system.md) | The screen passes the [quality bar](../ui/design-system.md#quality-bar) |
| 5 | **Builder self-check.** Typecheck, lint, touched tests; `pnpm docs:check` if docs changed; re-read the diff | [validation](validation.md) | |
| 6 | **Independent review.** Someone who did not build it reads the code | `code-reviewer`, `docs-reviewer` sub-agents, or a person | At least two rounds when it ships; stop when a round finds nothing new |
| 7 | **QA real run.** Full suite with retries off, plus the proof that fits the change; the smoke test for cross-service flows | `validate-change` skill, [validation](validation.md#proof-on-a-real-run), `pnpm test:e2e` | A failure goes back to step 5 |
| 8 | **Pull request.** Every template section filled in, including what is not verified | [PR template](../../.github/pull_request_template.md), `handover` skill | Agents open or push only when asked |
| 9 | **Merge.** After review approval; link the team's tracker item, if any | | |
| 10 | **Deploy.** Development first, then staging and production with the same version; migrations run first | [environments](environments.md), [releasing](releasing.md) | |
| 11 | **Flag switch-on** (optional). Add the flag to an environment's values once that environment is checked; remove the flag when it is on everywhere | [feature flags](frontend.md#feature-flags) | The feature owner decides when; agents never switch it on themselves |
| 12 | **Status done.** Spec and roadmap updated together; gaps left open go to the plan or the backlog | [statuses](../planning/README.md#statuses) | `done` only when every criterion has a passing test |

Steps 1–2 can be one pull request and 3–4 another; keep each pull request to a few acceptance criteria.

## Roles

| Role | Does | Never |
|---|---|---|
| Builder | Writes the change and its tests, runs the self-check, fixes findings | Reviews or approves their own work |
| Reviewer | Reads the code and the requirements, verifies each finding in the code, sorts them must-fix / should-fix / nit | Edits the code; trusts the builder's summary |
| QA | Runs the full suite and the real-run proof, re-runs the signal that started the work | Calls something done without evidence |

One person or agent can hold several roles over time, but the reviewer is never the builder of the same change.

## Writing a brief

Every brief to a builder, reviewer or QA (person or sub-agent) says:

- **Goal:** what the change must do, with the feature and its acceptance criteria.
- **Files:** where to work or what to read (diff range, file list, the plan).
- **Ruled out:** what was already tried or decided, and what is out of scope.
- **Done looks like:** the checks to run and the report to return ([report template](validation.md#report-template)).

Give reviewers the code and the requirements, not your conclusions ("I think it works" makes them agree).
Check what a helper reports before repeating it as done.

## Stop and re-plan

- The same failure or the same kind of review finding twice → stop patching and go back to step 2.
- A contract has to change during the build → update `design.md` first, then the code on both sides.
- A new open question appears → mark it `[NEEDS CLARIFICATION]` in the spec and ask.

## Parallel work

- One writer per set of files at a time; others read or review.
- Independent features run in separate branches, sessions or worktrees.
- Work that touches the same contract is done in order: the contract first, then each side.
