---
name: exodus-architecture
description: Orientation for the Exodus NestJS monorepo — where code lives, how the account and auth services, Arque event sourcing, Kafka async events, Redis and the Mongo/Postgres repository components fit together. Use before planning any change that touches more than one file, when asked "how does X work here", or when unsure which package owns something.
---

# Exodus architecture orientation

## Map

| Path | Owns |
|---|---|
| `apps/account` | Account aggregate (event-sourced), read model, `/accounts/*`, `/internal/accounts` |
| `apps/auth` | Credentials, sessions, JWT/JWKS, `/auth/*`, reacts to `AccountStatusChanged` |
| `apps/migration` | Timestamped migrations: `migrations/mongo/`, `migrations/postgres/` |
| `packages/repository` | Driver-free `Repository<T>`, word-based `Filter<T>` (`normalizeFilter`), keyset `connection()`, `DuplicateKeyError`, `InMemoryRepository`, contract tests (`/testing`) |
| `packages/mongodb-repository` | `MongooseRepository`, `MongoDatabaseModule`, `MongoTokens` |
| `packages/postgresql-repository` | `DrizzleRepository`, `PostgresDatabaseModule`, `PostgresTokens` |
| `packages/nestjs-infra` | `main.ts` building blocks (`parseServiceOptions`, `startHttpApp`, `startApplicationContext`), `AllExceptionsFilter`, Redis/Redlock, Arque + async-event option factories, HTTP conventions, `@Idempotent`, health |
| `packages/logger` | Structured logger (contexts, levels, text/JSON, secret redaction) + `NestLogger` adapter |
| `packages/testing` | Test kit: in-memory MongoDB replica set, provider mocks (Kafka, Redis, JWKS), test access tokens |
| `packages/auth-guard` | `JwtAuthGuard` (global), `@Public`, `@Roles`, `@CurrentUser`, `InternalApiKeyGuard` |
| `packages/common` | Cross-service contracts: enums, Arque event types, integration (async) events |
| `packages/arque`, `packages/nestjs-arque-module` | Event-sourcing framework + Nest wiring |
| `packages/async-event-module` | Kafka async events (+ BullMQ delays on Redis) |

## Runtime

- Each app is one bundle started in a mode: `--mode app | asyncevent | projection --projections <id>`
  (`src/program.ts` parses options, `src/main.ts` `bootstrap()` has one block per mode,
  entry modules live in `src/apps/<mode>/`).
- Writes: controller → command service → `aggregate.process(command)` → events saved (event store) and
  streamed (Kafka `exodus.main`) → broker → projection → read model; the controller then dispatches
  integration events. Reads: controller → query service → read-model repository (`connection()` lists).
- Errors: features throw `DomainError` subclasses; the global `AllExceptionsFilter` maps them to HTTP.
- Cross-service: synchronous `auth → account POST /internal/accounts` (idempotent, `x-internal-api-key`);
  asynchronous integration events on `async-event-<context>` topics (`AccountCreated`, `AccountStatusChanged`).
- Tokens: auth signs ES256 access tokens; other services verify via `AUTH_JWKS_URL`.

## Before you change things

1. Read `docs/architecture/overview.md` (C4 diagrams) and the relevant ADR in `docs/adr/`.
2. Follow `AGENTS.md` rules (repository pattern, no secrets in events, idempotent handlers, `import type`).
3. Persistence: MongoDB active; PostgreSQL providers are the commented block next to it.
4. Verify with `pnpm typecheck && pnpm test`.
