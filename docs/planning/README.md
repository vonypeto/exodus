# Planning: what we build and how "done" is judged

Each feature has its own folder in [`features/`](features/) with three files. The split follows
[GitHub Spec Kit](https://github.com/github/spec-kit/blob/main/spec-driven.md) (the spec says *what* and
*why*, the plan says *how*), acceptance criteria follow the
[Gherkin](https://cucumber.io/docs/gherkin/reference/) Given / When / Then rules, and the rest of `docs/`
follows [Diátaxis](https://diataxis.fr/) (guides, reference, explanation kept apart).

| File | Answers | Written by | No… |
|---|---|---|---|
| `spec.md` | Problem, user stories, **acceptance criteria**, requirements, success criteria, out of scope, open questions | Product owner / lead, reviewed by the team | technology, endpoints or tables |
| `plan.md` | Approach and ADRs, where the code lives, data and events, failure modes, **acceptance criteria → tests**, tasks, risks | Engineers | user stories |
| `design.md` | System architecture of the feature, **sequence diagrams** with requests and responses, request/response contracts, **UI** (screens, screen flow, wireframes, states), data model | Engineers | copies of `docs/api` (link it) |

| Also here | Purpose |
|---|---|
| [roadmap.md](roadmap.md) | Every feature in priority order with its status. Start here. |
| [backlog.md](backlog.md) | Cross-cutting known gaps, and gaps with no feature yet. A gap for one feature goes in its `plan.md`. |
| [templates/](templates/) | Copy `spec.md`, `plan.md` and `design.md` to start a feature. |

## Workflow

```mermaid
flowchart LR
    I["Request"] --> S["spec.md<br/>stories, acceptance criteria"]
    S --> R{"Open questions<br/>left?"}
    R -->|yes| S
    R -->|no| P["plan.md + design.md<br/>approach, diagrams, contracts"]
    P --> B["Build<br/>failing test first"]
    B --> V["Validate<br/>review + real run"]
    V --> D["Done<br/>status + docs updated"]
```

1. **Start a feature:** copy `templates/` to `features/NNN-short-name/` (next free number) and add a row to
   the roadmap.
2. **Spec first.** Write acceptance criteria as numbered scenarios (`AC1`, `AC2`…): one behaviour each,
   3–5 steps, outcomes a user or another system can see. Mark anything undecided
   `[NEEDS CLARIFICATION: question]`; don't guess.
3. **Plan and design** once no open questions remain. Read the code first. Each decision traces to an
   acceptance criterion; a lasting decision also gets an [ADR](../adr/).
4. **Build** in small pull requests (one or a few acceptance criteria each, about 400 lines at most).
5. **Status:** update the feature's `spec.md` and the roadmap together.

The full path, including review, QA, deploy and flag switch-on, with roles and briefs:
[feature workflow](../guides/feature-workflow.md).

## Statuses

- `planned`: not started.
- `in progress`: being built, or built but not every acceptance criterion has a passing test yet (the plan's
  open tasks say what is left).
- `done`: every acceptance criterion has a passing test.
- `parked`: stopped on purpose; the spec says why.

## Definition of ready

- No `[NEEDS CLARIFICATION]` left in the parts being built; dependencies are done or stubbed.
- The plan names the files that change and the test that will prove each acceptance criterion.

## Definition of done

- Every acceptance criterion has a passing test listed in `plan.md`.
- `pnpm typecheck`, `pnpm lint`, `pnpm docs:check`, `pnpm test` and `pnpm test:web` are green, plus
  `tools/e2e/smoke.sh` when the plan maps an acceptance criterion to it.
- Validated with an independent review and a real run ([validation guide](../guides/validation.md)).
- Spec status, roadmap, `design.md` contracts and the affected guides or `docs/api` are updated in the same
  pull request; gaps left open are in the feature's `plan.md` or, if cross-cutting, [backlog.md](backlog.md).

## For AI agents

- Find the feature in [roadmap.md](roadmap.md) before reading code. If the request has none, write its
  `spec.md` from the template and show it to the user before building (`project-planning` skill).
- Never mark a feature `done` without the validation result; say what is unverified in the pull request.
