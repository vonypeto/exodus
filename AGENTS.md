# AGENTS.md — working agreement for AI coding agents (and humans)

This file is read by Claude Code, Codex, Cursor, Copilot and other agents. Keep it short,
factual and current: it is loaded into every session. Details live in [`docs/`](docs/README.md).

## What this repo is

Exodus is a **NestJS microservice boilerplate** in an Nx + pnpm monorepo:

- `apps/account` — event-sourced account service (Arque aggregate → Kafka → projection → read model); owns
  registration (`POST /accounts/register`) and the admin CRUD (`/accounts`, soft delete = status `DELETED`);
  creates the predefined backoffice admin from `BOOTSTRAP_ADMIN_*`.
- `apps/auth` — authentication: credentials (its account projection), sessions, ES256 JWT + JWKS,
  refresh-token rotation. No register route.
- `apps/report` — backoffice reports (admin only, port 3003): its own read model from account events
  (projection) and the audit log from `AuditLogged` async events (ADR 0010).
- `apps/web` — React SPA (Vite, TanStack Router + Query, Tailwind, shadcn/ui) for members and the backoffice,
  served by nginx, which forwards `/api/<service>` to the services; feature flags from `FEATURE_FLAGS`.
  Guide: `docs/guides/frontend.md`.
- `apps/migration` — timestamped migrations for MongoDB and PostgreSQL (`<unix-ts>-<name>.ts`).
- `packages/*` — shared building blocks (`@exodus/*`): repository contract (`repository`) with separate
  `mongodb-repository` and `postgresql-repository` implementations, infra wiring, auth guard, async events,
  Arque event sourcing, config, typed object ids (`object-id` + `ObjectType` in `shared`), `password-hasher`,
  domain errors (`common/src/errors/`).
- Deployment: root `Dockerfile` (targets `service`, `migration`, `web`), `docker-compose.yml`, Helm charts
  `apps/{auth,account,report,web,migration}/helm` on the library chart `deploy/helm/exodus-lib`, AWS in
  `docs/guides/deploy-aws.md`.

Read [`docs/architecture/overview.md`](docs/architecture/overview.md) before changing structure.
What to build and when it counts as done: [`docs/planning/`](docs/planning/README.md) (roadmap, feature folders with spec, plan and design,
stories with acceptance criteria, technical analysis). Find or write the story before coding.
Steps from request to production: [`docs/guides/feature-workflow.md`](docs/guides/feature-workflow.md).
Terms: [`docs/glossary.md`](docs/glossary.md).

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` (Node ≥ 24 LTS, pnpm ≥ 10; `nvm use` reads `.nvmrc`) |
| Typecheck everything | `pnpm typecheck` |
| Unit + integration tests | `pnpm test` (in-memory `mongod`, no Docker); validate with `TEST_RETRIES=0` |
| One project / file | `pnpm test apps/auth` · `pnpm test path/to/file.spec.ts` |
| Web app tests (Vitest, `apps/web/tests`, not in `pnpm test`) | `pnpm test:web` |
| PostgreSQL tests (when enabled) | `pnpm test:postgres` |
| Lint / format / docs check | `pnpm lint` · `pnpm format` · `pnpm docs:check` |
| Build a service | `pnpm nx build @exodus/auth` (→ `dist/auth/main.js`) |
| Local infrastructure | `pnpm infra:up` / `pnpm infra:down` (Docker) |
| Run a service in dev | `cp .env.sample .env` then `pnpm nx dev @exodus/auth` (other modes: `dev:projection`, account and report `dev:asyncevent`) |
| Run the web app in dev | `pnpm nx dev @exodus/web` (http://localhost:3000, proxies `/api/*` to the dev services) |
| Migrations | `pnpm migrate -- --driver=mongo` · `pnpm nx run @exodus/migration:create --name="add x" --driver=postgres` |
| Whole stack in Docker | `pnpm docker:up` (web on http://localhost:3000; not `pnpm up`, which updates dependencies) · `pnpm docker:up:auth` · `pnpm docker:up:account` · `pnpm docker:up:report` · `pnpm docker:down` |
| End-to-end smoke test | `pnpm test:e2e` (`tools/e2e/smoke.sh`; `ADMIN_PASSWORD`, `REPORT_URL`, `WEB_URL` add backoffice checks) |
| Kubernetes test deploy | `pnpm deploy:k8s:test [auth\|account\|report\|web]` (`deploy/k8s/test/deploy.sh`) |

## Rules that are easy to get wrong

1. **Repository pattern only.** Services depend on `Repository<T>` (from `@exodus/repository`, driver-free)
   injected by a Symbol token. Never import Mongoose models or Drizzle tables into services/controllers.
2. **MongoDB and PostgreSQL are separate components; MongoDB is active.** Packages: `@exodus/mongodb-repository`
   and `@exodus/postgresql-repository`. Per feature: `repositories/<feature>.repository.ts` (interface only),
   `repositories/mongodb/` and `repositories/postgresql/`. The feature module lists the Mongo provider and a
   commented Postgres provider side by side; each entry module (`src/apps/*/*.module.ts`) does the same
   inline for its database modules. Keep both behaviourally identical — `packages/repository/src/testing/repository.contract.ts`
   enforces it.
3. **Never put plaintext secrets in events, logs or responses.** Event streams are immutable and fan out to
   every consumer. The one exception is the scrypt `passwordHash` in `MemberAccountCreated`, which only auth's
   projection reads; the account state and read model never store it (ADR 0003). Refresh tokens are stored
   only as SHA-256 hashes.
4. **Event type ids are permanent once deployed.** Never renumber or reuse a deployed `EventType` value; add a
   new event type and keep handling the old one until no stored event uses it.
5. **Handlers must be idempotent.** Kafka delivers at least once; projections may replay. In an async-event
   handler, throwing means "retry this event" and a handler that keeps throwing stops its consumer, so catch,
   log and return for errors that can never succeed. Deduplication marks an event only after its handler
   succeeds; `dispatch` rethrows a failed send (`packages/async-event-module`, ADR 0009).
6. **`import type` for type-only imports used in decorated constructors/methods.** SWC emits decorator
   metadata; a non-type import of an interface breaks the Rollup bundle (see `docs/runbooks/troubleshooting.md`).
7. **Migrations are immutable and timestamped.** Add a new file; never edit an applied one. Keep Postgres
   SQL in sync with the Drizzle schema (`repositories/postgresql/*.postgresql.repository.ts`) in the same change.
8. **Where each tool is used** (ADR 0009); never synchronous HTTP between services:
   aggregate command = create/change state; projection = state another service needs; async event = side
   effects only; DataLoader (`DataloaderService`) = batch by-id reads within one request. Example:
   registration is one `AccountService.registerMember` command (unique email/username reserved first,
   `features/reservation/`); auth builds credentials with `--mode projection --projections account`;
   `AccountCreated` triggers the welcome flow. Controllers dispatch async events after the use case, naming
   targets (`dispatch([AsyncEventContexts.Account], …)`), and a failed dispatch is logged, not returned.
   Audit: every admin or member change in the account controller also dispatches `AuditLogged` (actor, action,
   target, changed fields, never secrets) to `[AsyncEventContexts.Report]`; new routes that change an account must do the same.
   The report service reads account state through its own projection, never the account database (ADR 0010).
9. **Always validate, never assume.** Builder self-check → independent review (`code-reviewer` sub-agent,
   briefed with the diff and requirements, not conclusions) → QA with real-run proof; at least two review
   rounds for anything that ships. Cite evidence (`file:line`, command output); mark guesses "(hypothesis)"
   and unchecked items "(unverified)". Same failure twice → re-plan. See `docs/guides/validation.md`
   and the `validate-change` skill. Never push or open a PR unless asked.

## Code style (summary — full guide in `docs/guides/coding-standards.md`)

- Layout: entry apps in `src/apps/<entry-app>/` (`app`, `<name>-projection`, `async-event`),
  `src/program.ts` + `src/main.ts`, features in
  `features/<feature>/{<feature>.service.ts (commands and reads), <feature>.module.ts, repositories/, libs/}`,
  per-request DataLoaders in `src/apps/app/dataloader.service.ts` (cached on the request object).
- `libs/tokens.ts` holds DI tokens, `libs/config.ts` holds options types, defaults and config keys.
  Entity types live in the repository file (`repositories/<feature>.repository.ts`).
- Ids: `ObjectId.generate(ObjectType.X)` (16 bytes: type, ms time, random); append new types to
  `packages/shared/src/libs/object-type.ts`, never renumber.
- One reason to change per class; controllers translate HTTP ↔ use cases and dispatch async events;
  features never dispatch. Errors extend `DomainError` in `packages/common/src/errors/<domain>.ts`; the
  global `AllExceptionsFilter` maps them.
- Lists use `repository.connection()` (keyset), filters use the word-based vocabulary
  (`docs/guides/repository-filtering-and-scaling.md`); every query needs a matching index + migration.
- Keep code simple. Intention-revealing names, no magic numbers (named constants), no commented-out code
  except the deliberate Mongo/Postgres switch blocks, no `console.log` (use Nest `Logger`). Comments explain
  a non-obvious *why*; remove redundant ones.
- Web (`apps/web`): server state only in TanStack Query, forms with react-hook-form + a zod schema mirroring
  the backend DTO, route guards in `beforeLoad`, calls through `src/lib/api.ts` (`/api/<service>/…`), runtime
  config from `/config.json`, no secrets in the bundle (`docs/guides/frontend.md`).
- Screens: read `docs/ui/design-system.md` before changing any screen and pass its quality bar before merge.
- Add or update tests with every behaviour change: unit (in-memory fakes) first, integration for HTTP/DB in
  `apps/<svc>/tests/<entry-app>/` using `setupFixture()` from its `fixture.ts`; test data helpers are
  `generate*` functions in `tests/helpers/generate-*.ts`.

## Definition of done

- [ ] The feature's `spec.md` (acceptance criteria) and `plan.md` (AC → tests) exist in `docs/planning/features/`; status updated.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm docs:check`, `TEST_RETRIES=0 pnpm test` and `pnpm test:web` pass; new
      behaviour has a test that failed first.
- [ ] Validated with the `validate-change` loop: independent review (2+ rounds when it ships) and real-run
      proof (e.g. contract suite on Mongo **and** PGlite, built bundle booted); the report lists what is unverified.
- [ ] Docs updated when behaviour, configuration or architecture changed (`docs/`, ADR if a decision was made).
- [ ] `.env.sample` updated for new configuration keys.
- [ ] The pull request description follows `.github/pull_request_template.md` (verified / not verified, deploy notes);
      gaps left open are in the feature's `plan.md` or, if cross-cutting, `docs/planning/backlog.md`. No dated status files in `docs/` ([handover guide](docs/guides/handover.md)).
- [ ] Personal and agent session notes only in the git-ignored `.notes/` (personal agent instructions: `CLAUDE.local.md`).

## Skills and sub-agents

Project skills live in `.claude/skills/` (Claude Code loads them automatically; other agents can read the
`SKILL.md` files directly): start with `project-planning`, finish with `validate-change` and `handover`. External skills are managed with [skills.sh](https://skills.sh) and pinned in
`skills-lock.json` — run `pnpm skills:install` after cloning. For `apps/web` use `vercel-react-best-practices`,
`frontend-design` and `shadcn`. See `docs/guides/ai-agents.md`.
