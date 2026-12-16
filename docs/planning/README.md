# Planning: what we are building and how "done" is judged

Read this before starting work. Every change belongs to a **story** inside an **epic**; the story says
*what* must be true when it is done (acceptance criteria) and the epic's technical analysis says *how*.

| Document | Purpose |
|---|---|
| [roadmap.md](roadmap.md) | Epics in priority order with status. Start here. |
| [epics/](epics/) | One file per epic: goal, stories with acceptance criteria, technical analysis with sequence diagrams, tasks, risks. |
| [TEMPLATE.md](TEMPLATE.md) | Copy to start a new epic. |
| [backlog.md](backlog.md) | Known gaps not in a story yet. |
| [../architecture/overview.md](../architecture/overview.md) | High-level system architecture (C4 context and containers). |

## Workflow

```mermaid
flowchart LR
    I["Idea / request"] --> E["Epic file<br/>goal, scope, stories"]
    E --> A["Acceptance criteria<br/>Given / When / Then"]
    A --> T["Technical analysis<br/>sequence diagram, data, risks"]
    T --> B["Build<br/>failing test first"]
    B --> V["Validate<br/>review + QA (docs/guides/validation.md)"]
    V --> D["Done<br/>status + docs updated, PR describes it"]
```

1. **Epic** — one user-visible outcome. Write the goal in one sentence and what is out of scope.
2. **Stories** — the smallest slices that each deliver value on their own (one PR each, ~400 lines max).
3. **Acceptance criteria** — Given / When / Then, testable, no implementation detail. Each criterion maps
   to at least one test (name the spec file in the story when it exists).
4. **Technical analysis** — where the change goes, a sequence diagram of the main flow, data/index
   changes, failure modes, what is reused. Check it against the code before building.
5. **Status** — `planned` → `in progress` → `done` (only with the validation report) or `parked`.

## Definition of ready (a story can start)

- Acceptance criteria written and agreed; dependencies done or stubbed.
- Technical analysis names the files/modules and the tests that prove each criterion.

## Definition of done (a story is finished)

- Every acceptance criterion has a passing test; `pnpm typecheck`, `pnpm lint`, `pnpm test` green.
- Validated with the `validate-change` loop (independent review, real-run proof).
- Docs and the epic status updated; the PR description says what was and was not verified; open gaps are in
  [backlog.md](backlog.md).

## For AI agents

- Find the story you are working on in `epics/` before reading code; if none exists, create it from
  `TEMPLATE.md` and show it to the user first.
- Never mark a story `done` without the validation report; record what is unverified.
- The `project-planning` skill (`.claude/skills/project-planning/`) walks through this.
