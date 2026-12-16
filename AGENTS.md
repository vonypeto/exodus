# AGENTS.md — working agreement for AI coding agents (and humans)

This file is read by Claude Code, Codex, Cursor, Copilot and other agents. Keep it short,
factual and current: it is loaded into every session. Details live in [`docs/`](docs/README.md).

## What this repo is

Exodus is a **NestJS microservice boilerplate** in an Nx + pnpm monorepo:

- `apps/account` — event-sourced account service (Arque aggregate → Kafka → projection → read model).
- `apps/auth` — authentication: credentials, sessions, ES256 JWT + JWKS, refresh-token rotation.
- `apps/migration` — timestamped migrations for MongoDB and PostgreSQL (`<unix-ts>-<name>.ts`).
- `packages/*` — shared building blocks (`@exodus/*`): repository contract (`repository`) with separate
  `mongodb-repository` and `postgresql-repository` implementations, infra wiring, auth guard, async events,
  Arque event sourcing, config, object ids.

Read [`docs/architecture/overview.md`](docs/architecture/overview.md) before changing structure.

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` (Node ≥ 22, pnpm ≥ 10) |
| Typecheck everything | `pnpm typecheck` |
| Unit + integration tests | `pnpm test` (MongoDB tests start an in-memory `mongod`; no Docker) |
| One project / file | `pnpm test apps/auth` · `pnpm test path/to/file.spec.ts` |
| PostgreSQL tests (when enabled) | `pnpm test:postgres` |
| Lint / format | `pnpm lint` · `pnpm format` |
| Build a service | `pnpm nx build @exodus/auth` (→ `dist/auth/main.js`) |
| Local infrastructure | `pnpm infra:up` / `pnpm infra:down` (Docker) |
| Run a service in dev | `cp .env.sample .env` then `pnpm nx dev @exodus/auth` |
| Migrations | `pnpm migrate -- --driver=mongo` · `pnpm nx run @exodus/migration:create --name="add x" --driver=postgres` |

## Rules that are easy to get wrong

1. **Repository pattern only.** Services depend on `Repository<T>` (from `@exodus/repository`, driver-free)
   injected by a Symbol token. Never import Mongoose models or Drizzle tables into services/controllers.
2. **MongoDB and PostgreSQL are separate components; MongoDB is active.** Packages: `@exodus/mongodb-repository`
   and `@exodus/postgresql-repository`. Per feature: `repositories/<feature>.repository.ts` (interface only),
   `repositories/mongodb/` and `repositories/postgresql/`. The feature module lists the Mongo provider and a
   commented Postgres provider side by side; `apps/*/src/libs/persistence.ts` does the same for database
   modules. Keep both behaviourally identical — `packages/repository/src/testing/repository.contract.ts`
   enforces it.
3. **Never put secrets in events, logs or responses.** Event streams are immutable and fan out to every
   consumer. Passwords live only as scrypt hashes in `auth` credentials; refresh tokens only as SHA-256 hashes.
4. **Event type ids are permanent.** Never renumber or reuse an `EventType` value; deprecate instead.
5. **Handlers must be idempotent.** Kafka delivers at least once; projections may replay.
6. **`import type` for type-only imports used in decorated constructors/methods.** SWC emits decorator
   metadata; a non-type import of an interface breaks the Rollup bundle (see `docs/runbooks/troubleshooting.md`).
7. **Migrations are immutable and timestamped.** Add a new file; never edit an applied one. Keep Postgres
   SQL in sync with the Drizzle schema (`repositories/postgresql/*.postgresql.repository.ts`) in the same change.
8. **Cross-service calls** go through an interface (e.g. `AccountClient`) with timeout + retry, and target
   idempotent endpoints. Service-to-service routes live under `/internal/*` and use `InternalApiKeyGuard`.

## Code style (summary — full guide in `docs/guides/coding-standards.md`)

- Feature folders: `features/<feature>/{<feature>.service.ts, <feature>.module.ts, repositories/, libs/}`.
- One reason to change per class; controllers translate HTTP ↔ use cases; domain errors are mapped to HTTP
  by an exception filter, never thrown as `HttpException` from services.
- Intention-revealing names, no magic numbers (named constants), no commented-out code except the
  deliberate Mongo/Postgres switch blocks, no `console.log` (use Nest `Logger`).
- Add or update tests with every behaviour change: unit (in-memory fakes) first, integration for HTTP/DB.

## Definition of done

- [ ] `pnpm typecheck` and `pnpm test` pass; new behaviour has tests.
- [ ] Docs updated when behaviour, configuration or architecture changed (`docs/`, ADR if a decision was made).
- [ ] `.env.sample` updated for new configuration keys.
- [ ] A handover note in `docs/handover/` for multi-session or multi-person work (template provided).

## Skills and sub-agents

Project skills live in `.claude/skills/` (Claude Code loads them automatically; other agents can read the
`SKILL.md` files directly). External skills are managed with [skills.sh](https://skills.sh) and pinned in
`skills-lock.json` — run `pnpm skills:install` after cloning. See `docs/guides/ai-agents.md`.
