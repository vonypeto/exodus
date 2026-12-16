# Glossary

Words used across Exodus docs, skills and reviews. One line each; the link holds the detail.

## Planning and process

| Term | Meaning | Where defined |
|---|---|---|
| Feature | One numbered folder of work (`docs/planning/features/NNN-name/`) with a spec, a plan and a design | [planning/README.md](planning/README.md) |
| Spec | `spec.md`: problem, stories, acceptance criteria, requirements. What and why, no technology | [planning/README.md](planning/README.md) |
| Plan | `plan.md`: approach, where the code lives, each acceptance criterion mapped to its test, tasks, risks | [planning/README.md](planning/README.md) |
| Design | `design.md`: architecture, sequence diagrams, request/response and event contracts, UI, data model | [planning/README.md](planning/README.md) |
| Acceptance criterion (`ACn`) | One observable behaviour as Given / When / Then, numbered `AC1`, `AC2`… in the spec | [planning/README.md](planning/README.md) |
| Requirement (`FR-n`) | One testable rule the system must follow, numbered `FR-1`, `FR-2`… in the spec | [templates/spec.md](planning/templates/spec.md) |
| `[NEEDS CLARIFICATION: …]` | Marks an undecided point in a spec instead of a guess; none may be left in the part being built | [planning/README.md](planning/README.md) |
| Status | `planned`, `in progress`, `done` (every criterion has a passing test) or `parked`; kept the same in `spec.md` and the roadmap | [planning/README.md](planning/README.md#statuses) |
| Definition of ready | When building may start: no open clarifications, the plan names files and tests | [planning/README.md](planning/README.md#definition-of-ready) |
| Definition of done | When a change counts as finished: tests, checks, validation, docs and status updated | [AGENTS.md](../AGENTS.md#definition-of-done), [planning/README.md](planning/README.md#definition-of-done) |
| Backlog gap | A known gap that belongs to no single feature; a gap for one feature lives in that feature's plan | [planning/backlog.md](planning/backlog.md) |
| Roadmap | Every feature in priority order with its status | [planning/roadmap.md](planning/roadmap.md) |
| ADR | Architecture decision record: one lasting decision with its context and trade-offs | [adr/](adr/) |
| Quality bar | The checklist a screen passes before merge | [ui/design-system.md](ui/design-system.md#quality-bar) |
| Feature workflow | The steps from request to switched on in production | [guides/feature-workflow.md](guides/feature-workflow.md) |
| Builder | Whoever writes the change; checks it first but never reviews their own change | [guides/validation.md](guides/validation.md) |
| Independent review | A review by someone who did not build the change, given the code and the requirements, not the builder's conclusions | [guides/validation.md](guides/validation.md) |
| QA, real-run proof | Proof on a running system (built bundle, real database, running stack), beyond unit tests | [guides/validation.md](guides/validation.md#proof-on-a-real-run) |
| Handover | Passing work on through the pull request; lasting facts go into `docs/`, personal notes into `.notes/` | [guides/handover.md](guides/handover.md) |
| `docs:check` | `pnpm docs:check`: links resolve, feature folders have every section, statuses match, every criterion has a test row | [guides/ai-agents.md](guides/ai-agents.md#ai-peer-review) |
| Skill | A step-by-step procedure in `.claude/skills/<name>/SKILL.md` that an agent loads when its description matches | [guides/ai-agents.md](guides/ai-agents.md) |
| Sub-agent | A helper agent with its own brief, e.g. `code-reviewer`, `docs-reviewer` | [guides/ai-agents.md](guides/ai-agents.md) |

## System

| Term | Meaning | Where defined |
|---|---|---|
| Service mode | How one service bundle is started: `app` (HTTP), `projection`, `asyncevent`. Migrations run from their own app and image (`apps/migration`) | [ADR 0001](adr/0001-monorepo-and-service-modes.md) |
| Entry app | The module for one mode, in `src/apps/<entry-app>/` (`app`, `<name>-projection`, `async-event`) | [guides/coding-standards.md](guides/coding-standards.md#folder-structure) |
| Aggregate | An event-sourced entity (the account) whose state is rebuilt from its events; changed only by commands | [architecture/messaging.md](architecture/messaging.md) |
| Domain event | An immutable fact stored by an aggregate, e.g. `MemberAccountCreated`; its numeric type id is permanent once deployed | [architecture/messaging.md](architecture/messaging.md) |
| Projection | A handler set that builds state from domain events, in the owning service or another one (`auth.projection.account`) | [architecture/messaging.md](architecture/messaging.md) |
| Read model | The query-friendly copy a projection writes (account list, report totals); may lag behind the aggregate | [architecture/data.md](architecture/data.md) |
| Async event | A message for side effects after a change (`AccountCreated`, `AuditLogged`); never used to create or share state | [ADR 0009](adr/0009-services-communicate-through-async-events.md) |
| Context, target | The service an async event is sent to (`AsyncEventContexts.Account`, `.Report`); each context is one topic | [architecture/messaging.md](architecture/messaging.md) |
| Reservation | A unique email or username claimed before the registration command and released if it fails | [features/001](planning/features/001-member-registration/plan.md) |
| Bootstrap admin | The predefined backoffice admin created once at account startup from `BOOTSTRAP_ADMIN_*` | [features/004](planning/features/004-backoffice-account-management/design.md) |
| Audit log | Who changed what, built by the report service from `AuditLogged` async events | [ADR 0010](adr/0010-report-projection-and-audit-async-event.md) |
| Repository | The driver-free `Repository<T>` contract with MongoDB and PostgreSQL implementations | [ADR 0005](adr/0005-repository-pattern-mongo-and-postgres.md) |
| Contract test | One suite run against every repository implementation so they behave the same | [guides/testing.md](guides/testing.md#layers) |
| Keyset page, `connection()` | Cursor-based list pages; never `skip` | [guides/repository-filtering-and-scaling.md](guides/repository-filtering-and-scaling.md) |
| Domain error | An error class extending `DomainError`, mapped to HTTP by the global filter | [ADR 0007](adr/0007-domain-errors-and-global-exception-filter.md) |
| Fixture, `setupFixture()` | Test helper that boots a real entry module on a fresh in-memory database | [guides/testing.md](guides/testing.md#integration-tests) |
| Smoke test | `pnpm test:e2e` (`tools/e2e/smoke.sh`): a short end-to-end run against running services | [guides/getting-started.md](guides/getting-started.md) |
| Feature flag | A kebab-case name in `FEATURE_FLAGS` that switches a page on per environment; it hides pages, it does not protect APIs | [guides/frontend.md](guides/frontend.md#feature-flags) |
| Environment block | The `development`, `staging` or `production` block in a chart's `values.yaml`, merged over the defaults | [guides/environments.md](guides/environments.md#values) |
| Migration | A timestamped, immutable script in `apps/migration/migrations/{mongo,postgres}/` | [architecture/data.md](architecture/data.md#migrations) |
