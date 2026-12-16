# Switching a service from MongoDB to PostgreSQL

MongoDB and PostgreSQL are separate components (`@exodus/mongodb-repository`,
`@exodus/postgresql-repository`). Switching is an explicit code change, reviewed like any other.

## Steps (example: auth)

1. **Database module** — `apps/auth/src/libs/persistence.ts`: comment `MongoDatabaseModule.forRoot(...)`,
   uncomment `PostgresDatabaseModule.forRoot({ uriConfigKey: 'AUTH_POSTGRES_URI' })`.
2. **Repository providers** — `apps/auth/src/features/auth/auth.module.ts`: comment the Mongo providers and
   their imports; uncomment the PostgreSQL providers and their imports
   (`repositories/postgresql/*.postgresql.repository.ts`, `PostgresTokens`).
3. **Schema** — `pnpm migrate -- --driver=postgres` (creates `credentials`, `sessions`).
4. **Config** — set `AUTH_POSTGRES_URI` (and `POSTGRES_SSL_CA_PATH` in production).
5. **Tests** — enable the PostgreSQL twins: in `apps/auth/test/auth.postgres.integration.spec.ts` and
   `apps/migration/test/postgres-migrations.integration.spec.ts` uncomment the fixture and change
   `describe.skip` → `describe`; run `pnpm test:postgres`.
6. **Data** — if the service already has data, write a one-off migration that copies documents to rows
   (batch, idempotent) and run it before switching traffic.

For the account service the same applies to `apps/account/src/libs/persistence.ts` (read model + the Arque
event store: `arqueMongoOptions` ↔ `arquePostgresOptions`) and `features/account/account.module.ts`.

## Why not a runtime flag?

Explicit wiring keeps one driver in the bundle, makes the active database obvious in code review, and avoids
untested combinations (see ADR 0005).
