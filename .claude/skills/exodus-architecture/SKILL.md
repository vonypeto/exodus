---
name: exodus-architecture
description: Orientation for the Exodus NestJS monorepo — where code lives, how the account and auth services, Arque event sourcing, Kafka async events, Redis and the Mongo/Postgres repository components fit together. Use before planning any change that touches more than one file, when asked "how does X work here", or when unsure which package owns something.
---

# Exodus architecture orientation

## Map

| Path | Owns |
|---|---|
| `apps/account` | Account aggregate (event-sourced), registration (`POST /accounts/register`, admin `POST /accounts`) guarded by unique-key reservations (`features/reservation/`), read model, `/accounts/*` |
| `apps/auth` | Credentials (account projection), sessions, JWT/JWKS, `/auth/*` |
| `packages/password-hasher` | scrypt `PasswordHasher` (account hashes, auth verifies) |
| `apps/migration` | Timestamped migrations: `migrations/mongo/`, `migrations/postgres/` |
| `packages/repository` | Driver-free `Repository<T>`, word-based `Filter<T>` (`normalizeFilter`), keyset `connection()`, `DuplicateKeyError`, `InMemoryRepository`, contract tests (`/testing`) |
| `packages/mongodb-repository` | `MongooseRepository`, `MongoDatabaseModule`, `MongoTokens` |
| `packages/postgresql-repository` | `DrizzleRepository`, `PostgresDatabaseModule`, `PostgresTokens` |
| `packages/nestjs-infra` | `main.ts` building blocks (`parseServiceOptions`, `startHttpApp`, `startApplicationContext`), `AllExceptionsFilter`, Redis/Redlock, Arque + async-event option factories, HTTP conventions, `@Idempotent`, health |
| `packages/logger` | Structured logger (contexts, levels, text/JSON, secret redaction) + `NestLogger` adapter |
| `packages/testing` | Test kit: in-memory MongoDB replica set, provider mocks (Kafka, Redis, JWKS), test access tokens |
| `packages/auth-guard` | `JwtAuthGuard` (global), `@Public`, `@Roles`, `@CurrentUser` |
| `packages/common` | Cross-service contracts: enums, Arque event types, async events, domain errors (`src/errors/`) |
| `packages/object-id`, `packages/shared` | 16-byte `ObjectId` ([type][ms time][random]); `ObjectType` enum (`shared/src/libs/object-type.ts`) |
| `packages/arque`, `packages/nestjs-arque-module` | Event-sourcing framework + Nest wiring |
| `packages/async-event-module` | Kafka async events (+ BullMQ delays on Redis); delivery semantics in `async-event.module.ts` |
| `Dockerfile`, `docker-compose.yml`, `apps/*/helm`, `deploy/` | Images (`service`/`migration` targets), compose profiles `services\|auth\|account`, Helm charts on `deploy/helm/exodus-lib`, k8s test deploy, AWS examples |

## Runtime

- Each app is one bundle started in a mode: `--mode app | asyncevent | projection --projections <id>`
  (`src/program.ts` parses options, `src/main.ts` `bootstrap()` has one block per mode,
  entry modules live in `src/apps/<mode>/`). Auth: app + projection; account: app + projection + asyncevent.
- Writes: controller → command service → `aggregate.process(command)` → events saved (event store) and
  streamed (Kafka `exodus.main`) → broker (account projection mode) → projections (account read model, auth
  credentials); the controller may then dispatch async events. Reads: lists via the feature service →
  read-model `connection()`; by id via `DataloaderService` (`src/apps/app/dataloader.service.ts`, one
  batched `findByIds` per request).
- Errors: features throw `DomainError` subclasses; the global `AllExceptionsFilter` maps them to HTTP.
- Cross-service (ADR 0009), no service-to-service HTTP: aggregate command to create/change state; projection
  for state another service needs (auth's `auth.projection.account`); async event for side effects only
  (`AccountCreated`, dispatched to `[AsyncEventContexts.Account]`); DataLoader for by-id reads in a request.
- Tokens: auth signs ES256 access tokens; other services verify via `AUTH_JWKS_URL`.

## Before you change things

1. Find the story in `docs/planning/` (`project-planning` skill); read `docs/architecture/overview.md`
   (C4 diagrams) and the relevant ADR in `docs/adr/`.
2. Follow `AGENTS.md` rules (repository pattern, no plaintext secrets in events, idempotent handlers, `import type`).
3. Persistence: MongoDB active; PostgreSQL providers are the commented block next to it.
4. Validate with the `validate-change` skill.
