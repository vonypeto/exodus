---
name: database-migration
description: Create, run or revert Exodus database migrations for MongoDB or PostgreSQL using the timestamp convention (<unix-timestamp>-<kebab-name>.ts in apps/migration/migrations/{mongo,postgres}). Use when adding a collection index, table, column or data backfill, or when a Drizzle schema in repositories/postgresql/ changes. Also when asked to "add a migration", "add an index", "run migrations" or "revert a migration".
---

# Database migrations

## Create

```bash
pnpm nx run @exodus/migration:create --name="add locale to credentials" --driver=postgres
# -> apps/migration/migrations/postgres/1797400000-add-locale-to-credentials.ts
```

Each file exports `description`, `up(context)` and `down(context)`:

```ts
export async function up(context: MigrationContext) {
  const sql = await context.postgres('AUTH_POSTGRES_URI');   // or: await context.mongo('AUTH_MONGODB_URI')
  await sql.query('ALTER TABLE credentials ADD COLUMN IF NOT EXISTS locale text');
}
```

## Rules

1. **Immutable**: never edit a migration that may have run anywhere; add a new one.
2. **Idempotent**: `IF NOT EXISTS` / `createIndex` with explicit names, so a crashed run can be retried.
3. **Reversible**: implement `down`; if impossible (data loss), throw with an explanation.
4. **In sync**: a Postgres migration ships in the same change as the Drizzle `pgTable` edit
   (`repositories/postgresql/`); a Mongo index migration mirrors the `indexes` declared in
   `repositories/mongodb/`.
5. **Large backfills**: batch (cursor + bulkWrite / `LIMIT` loops), log progress, never load whole collections.
6. One concern per migration; name says what it does.

## Run

```bash
pnpm migrate -- --driver=mongo              # apply pending (tracked in MIGRATION_MONGODB_URI/_migrations)
pnpm nx run @exodus/migration:status --driver=postgres
pnpm nx run @exodus/migration:down --driver=postgres   # reverts only the latest
```

The runner takes a lock (Mongo lock document / Postgres advisory lock) so two deploys can't migrate at once.

## Test

- Mongo: `apps/migration/tests/mongo-migrations.spec.ts` runs every file up/down on a real mongod.
- Postgres: `apps/migration/tests/postgres-migrations.spec.ts` (skipped until Postgres is active; uncomment fixture).
- ObjectId columns in Postgres are `text COLLATE "C"` (byte order = time order, keyset pagination uses
  the index). New tables must declare them that way.

## Gotchas

- Unique rules depend on the migrations' unique indexes: when the test MongoDB lost its data, the indexes
  went too and a duplicate email was accepted (`docs/runbooks/troubleshooting.md`). Re-run the migrations.
- A crashed run leaves `migrations are locked`: in Mongo delete `_migrations/__lock__`; the Postgres advisory
  lock drops with the session (troubleshooting).
- A rollback does not undo migrations, so a release only adds columns and indexes, never drops them
  (`docs/guides/releasing.md`).
