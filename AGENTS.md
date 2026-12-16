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
What to build and when it counts as done: [`docs/planning/`](docs/planning/README.md) (roadmap, epics,
stories with acceptance criteria, technical analysis). Find or write the story before coding.

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` (Node ≥ 24 LTS, pnpm ≥ 10; `nvm use` reads `.nvmrc`) |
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
   commented Postgres provider side by side; each entry module (`src/apps/*/*.module.ts`) does the same
   inline for its database modules. Keep both behaviourally identical — `packages/repository/src/testing/repository.contract.ts`
   enforces it.
3. **Never put secrets in events, logs or responses.** Event streams are immutable and fan out to every
   consumer. Passwords live only as scrypt hashes in `auth` credentials; refresh tokens only as SHA-256 hashes.
4. **Event type ids are permanent once deployed.** Never renumber or reuse a deployed `EventType` value; add a
   new event type and keep handling the old one until no stored event uses it.
5. **Handlers must be idempotent.** Kafka delivers at least once; projections may replay. In an async-event
   handler, throwing means "retry this event" and a handler that keeps throwing stops its consumer, so catch,
   log and return for errors that can never succeed (ADR 0009).
6. **`import type` for type-only imports used in decorated constructors/methods.** SWC emits decorator
   metadata; a non-type import of an interface breaks the Rollup bundle (see `docs/runbooks/troubleshooting.md`).
7. **Migrations are immutable and timestamped.** Add a new file; never edit an applied one. Keep Postgres
   SQL in sync with the Drizzle schema (`repositories/postgresql/*.postgresql.repository.ts`) in the same change.
8. **Services talk only through async events** (`@exodus/async-event-module`), never synchronous HTTP
   (ADR 0009). Controllers dispatch after the use case; consumers are idempotent and deduplicated.
9. **Always validate, never assume.** Builder self-check → independent review (`code-reviewer` sub-agent,
   briefed with the diff and requirements, not conclusions) → QA with real-run proof; at least two review
   rounds for anything that ships. Cite evidence (`file:line`, command output); mark guesses "(hypothesis)"
   and unchecked items "(unverified)". Same failure twice → re-plan. See `docs/guides/validation.md`
   and the `validate-change` skill.

## Code style (summary — full guide in `docs/guides/coding-standards.md`)

- Layout: entry apps in `src/apps/<mode>/`, `src/program.ts` + `src/main.ts`, features in
  `features/<feature>/{<feature>.service.ts, <feature>-query.service.ts, <feature>.module.ts, repositories/, libs/}`,
  integration tests in `apps/<svc>/tests/<entry-app>/`.
- `libs/tokens.ts` holds DI tokens, `libs/config.ts` holds options types, defaults and config keys.
  Entity types live in the repository file (`repositories/<feature>.repository.ts`).
- One reason to change per class; controllers translate HTTP ↔ use cases and dispatch integration events;
  features never dispatch. Errors extend `DomainError`; the global `AllExceptionsFilter` maps them.
- Lists use `repository.connection()` (keyset), filters use the word-based vocabulary
  (`docs/guides/repository-filtering-and-scaling.md`); every query needs a matching index + migration.
- Intention-revealing names, no magic numbers (named constants), no commented-out code except the
  deliberate Mongo/Postgres switch blocks, no `console.log` (use Nest `Logger`).
- Add or update tests with every behaviour change: unit (in-memory fakes) first, integration for HTTP/DB.

## Definition of done

- [ ] `pnpm typecheck`, `pnpm lint` and `pnpm test` pass; new behaviour has a test that failed first.
- [ ] Validated with the `validate-change` loop: independent review (2+ rounds when it ships) and real-run
      proof (e.g. contract suite on Mongo **and** PGlite, built bundle booted); the report lists what is unverified.
- [ ] Docs updated when behaviour, configuration or architecture changed (`docs/`, ADR if a decision was made).
- [ ] `.env.sample` updated for new configuration keys.
- [ ] A handover note in `docs/handover/` for multi-session or multi-person work (template provided).

## Skills and sub-agents

Project skills live in `.claude/skills/` (Claude Code loads them automatically; other agents can read the
`SKILL.md` files directly). External skills are managed with [skills.sh](https://skills.sh) and pinned in
`skills-lock.json` — run `pnpm skills:install` after cloning. See `docs/guides/ai-agents.md`.
