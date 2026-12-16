---
paths:
  - "apps/migration/**"
---

# Migrations (`apps/migration`)

Detail: the `database-migration` skill.

- Create files with `pnpm nx run @exodus/migration:create --name="…" --driver=<mongo|postgres>`. Names are
  `<unix-timestamp>-<kebab-name>.ts` and run in timestamp order.
- Both drivers in the same change: one file in `migrations/mongo/` and one in `migrations/postgres/`, matching
  the Mongo `indexes` and the Drizzle `pgTable` (see the existing pairs).
- Never edit a migration that may have run anywhere; add a new one, because applied files are recorded by
  name in `_migrations` and never run again.
- Idempotent (`IF NOT EXISTS`, named indexes) and reversible (`down`), so a crashed run can be retried.
- Unique rules live in these indexes, because without them duplicates get in (troubleshooting: duplicate
  email accepted on the test cluster).
- PostgreSQL id columns are `text COLLATE "C"`, because keyset pagination needs byte order (ADR 0008).
- Add, never drop, in one release, because a rollback does not undo migrations (`docs/guides/releasing.md`).
- Tests: `apps/migration/tests/*-migrations.spec.ts` apply `up` and `down` on a real mongod / PGlite.
