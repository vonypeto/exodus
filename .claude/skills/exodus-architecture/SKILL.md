---
name: exodus-architecture
description: Orientation for the Exodus NestJS monorepo — where code lives, how the account, auth and report services, the web app (backoffice), Arque event sourcing, Kafka async events, Redis and the Mongo/Postgres repository components fit together. Use before planning any change that touches more than one file, when asked "how does X work here", or when unsure which package owns something.
---

# Exodus architecture orientation

## Map

| Path | Owns |
|---|---|
| `apps/account` | Account aggregate (event-sourced), registration (`POST /accounts/register`, admin `POST /accounts`) guarded by unique-key reservations (`features/reservation/`), read model, `/accounts/*` (admin CRUD, soft delete), `AuditLogged` dispatch, backoffice admin bootstrap (`src/apps/app/admin-bootstrap.service.ts`) |
| `apps/auth` | Credentials (account projection), sessions, JWT/JWKS, `/auth/*` |
| `apps/report` | Admin reports `/reports/*` (port 3003): `report_accounts` from account events (projection `report.projection.account`), `audit_logs` from `AuditLogged` (asyncevent) — ADR 0010 |
| `apps/web` | React SPA (Vite, TanStack Router/Query, Tailwind, shadcn/ui), nginx forwarding `/api/<service>`, feature flags via `/config.json` — `docs/guides/frontend.md` |
| `packages/password-hasher` | scrypt `PasswordHasher` (account hashes, auth verifies) |
| `apps/migration` | Timestamped migrations: `migrations/mongo/`, `migrations/postgres/` |
| `packages/repository` | Driver-free `Repository<T>`, word-based `Filter<T>` (`normalizeFilter`), keyset `connection()`, `DuplicateKeyError`, `InMemoryRepository`, contract tests (`/testing`) |
| `packages/mongodb-repository` | `MongooseRepository`, `MongoDatabaseModule`, `MongoTokens` |
| `packages/postgresql-repository` | `DrizzleRepository`, `PostgresDatabaseModule`, `PostgresTokens` |
| `packages/nestjs-infra` | `main.ts` building blocks (`parseServiceOptions`, `startHttpApp`, `startApplicationContext`), `AllExceptionsFilter`, Redis/Redlock, Arque + async-event option factories, HTTP conventions, `@Idempotent`, health, `featureEnabled` (`FEATURE_FLAGS`) |
| `packages/logger` | Structured logger (contexts, levels, text/JSON, secret redaction) + `NestLogger` adapter |
| `packages/testing` | Test kit: in-memory MongoDB replica set, provider mocks (Kafka, Redis, JWKS), test access tokens |
| `packages/auth-guard` | `JwtAuthGuard` (global), `@Public`, `@Roles`, `@CurrentUser` |
| `packages/common` | Cross-service contracts: enums, Arque event types, async events, domain errors (`src/errors/`) |
| `packages/object-id`, `packages/shared` | 16-byte `ObjectId` ([type][ms time][random]); `ObjectType` enum (`shared/src/libs/object-type.ts`) |
| `packages/arque`, `packages/nestjs-arque-module` | Event-sourcing framework + Nest wiring |
| `packages/async-event-module` | Kafka async events (+ BullMQ delays on Redis); delivery semantics in `async-event.module.ts` |
| `Dockerfile`, `docker-compose.yml`, `apps/*/helm`, `deploy/` | Images (`service`/`migration`/`web` targets), compose profiles `services\|auth\|account\|report` (web only in `services`), Helm charts on `deploy/helm/exodus-lib`, k8s test deploy, AWS examples |

## Runtime

- Each app is one bundle started in a mode: `--mode app | asyncevent | projection --projections <id>`
  (`src/program.ts` parses options, `src/main.ts` `bootstrap()` has one block per mode,
  entry modules live in `src/apps/<mode>/`). Auth: app + projection; account and report: app + projection +
  asyncevent. The web app is static files behind nginx; the browser only talks to its origin.
- Writes: controller → command service → `aggregate.process(command)` → events saved (event store) and
  streamed (Kafka `exodus.main`) → broker (account projection mode) → projections (account read model, auth
  credentials, report read model); the controller then dispatches async events (`AccountCreated`, and
  `AuditLogged` to `[AsyncEventContexts.Report]` for every account change). Reads: lists via the feature service →
  read-model `connection()`; by id via `DataloaderService` (`src/apps/app/dataloader.service.ts`, one
  batched `findByIds` per request).
- Errors: features throw `DomainError` subclasses; the global `AllExceptionsFilter` maps them to HTTP.
- Cross-service (ADR 0009), no service-to-service HTTP: aggregate command to create/change state; projection
  for state another service needs (`auth.projection.account`, `report.projection.account`); async event for
  side effects only (`AccountCreated` to `[AsyncEventContexts.Account]`, `AuditLogged` to
  `[AsyncEventContexts.Report]`); DataLoader for by-id reads in a request.
- Tokens: auth signs ES256 access tokens; other services verify via `AUTH_JWKS_URL`.

## Before you change things

1. Find the feature in `docs/planning/features/` (`project-planning` skill); read `docs/architecture/overview.md`
   (C4 diagrams) and the relevant ADR in `docs/adr/`.
2. Follow `AGENTS.md` rules (repository pattern, no plaintext secrets in events, idempotent handlers, `import type`).
3. Persistence: MongoDB active; PostgreSQL providers are the commented block next to it.
4. Validate with the `validate-change` skill.
