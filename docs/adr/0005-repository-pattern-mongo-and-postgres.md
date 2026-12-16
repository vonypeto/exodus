# 0005 — Repository pattern with interchangeable MongoDB and PostgreSQL components

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The boilerplate must support MongoDB and PostgreSQL. Previous code mixed driver calls into services, and the
old Postgres repository created/altered tables at startup instead of using migrations.

## Decision

- `Repository<T>` (in the driver-free `@exodus/repository`) is the only persistence API services use,
  injected by token.
- Implementations live in **separate packages**: `@exodus/mongodb-repository` (`MongooseRepository`,
  MongoDB, **active**) and `@exodus/postgresql-repository` (`DrizzleRepository`, Drizzle ORM), plus
  `InMemoryRepository` in the core package for tests. A shared contract test suite runs against each.
- Per feature: `repositories/<feature>.repository.ts` (interface) with `mongodb/` and `postgresql/` subfolders.
- The switch is explicit code, not a runtime flag: each feature module lists the Mongo provider and a
  commented Postgres provider side by side; each entry module lists both database modules inline
  (MongoDB active, PostgreSQL commented).
- Schemas change only through timestamped migrations (`apps/migration`, `<unix-timestamp>-<name>.ts`).

## Alternatives considered

| Option | Why not |
|---|---|
| TypeORM / Prisma for both databases | TypeORM's Mongo support is limited; Prisma needs codegen and engines |
| `DATABASE_DRIVER` env flag | Both drivers loaded in every build; harder to reason about; rejected by the team |
| Auto-sync schema at startup | Unsafe in production; no review/rollback |

## Consequences

- Positive: services are database-agnostic and unit-testable with in-memory repositories.
- Negative: two schema definitions per entity (Mongoose fields + Drizzle table) must stay in sync — enforced by
  the contract tests and migration tests.
