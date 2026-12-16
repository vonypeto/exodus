# Data: repository pattern, MongoDB and PostgreSQL components, migrations

## One contract, three implementations

```mermaid
classDiagram
    class Repository~T~ {
        <<interface>>
        create(entity) T
        findById(id) T?
        findOne(filter) T?
        findMany(filter, options) T[]
        count(filter) number
        exists(filter) boolean
        updateById(id, patch) T?
        updateMany(filter, patch) number
        deleteById(id) boolean
    }
    class MongooseRepository~T~
    class DrizzleRepository~T~
    class InMemoryRepository~T~
    Repository <|.. MongooseRepository : MongoDB (active)
    Repository <|.. DrizzleRepository : PostgreSQL
    Repository <|.. InMemoryRepository : tests
```

| Package | Contents | Driver dependency |
|---|---|---|
| `@exodus/repository` | `Repository<T>`, `Filter<T>`, `DuplicateKeyError`, `InMemoryRepository`, contract tests (`/testing`) | none |
| `@exodus/mongodb-repository` | `MongooseRepository`, `MongoDatabaseModule` | mongoose |
| `@exodus/postgresql-repository` | `DrizzleRepository`, `PostgresDatabaseModule` | drizzle-orm, pg |

Inside a feature the same separation repeats:

```
repositories/
  credential.repository.ts                         interface: Repository<Credential>
  mongodb/credential.mongodb.repository.ts         Mongoose schema + factory (active)
  postgresql/credential.postgresql.repository.ts   Drizzle table + factory
```

- Entities use `ObjectId` and `Date` natively. Only the implementation knows the storage format
  (Mongo `Buffer` in `_id`; Postgres base58 `text`).
- Filters: equality, `{ $in }`, `{ $ne }`, and `null` (= missing) for compare-and-set updates.
- Unique-key violations always surface as `DuplicateKeyError` (→ HTTP 409).
- **Contract tests** (`packages/repository/src/testing/repository.contract.ts`) run the same behaviour suite
  against every implementation (Liskov substitution in practice).

## Choosing a database per service

MongoDB is active. PostgreSQL is a component you import — see
[guides/database-switching.md](../guides/database-switching.md). Each service owns its own database;
services never share tables or collections.

| Store | auth | account |
|---|---|---|
| MongoDB (active) | `AUTH_MONGODB_URI`: credentials, sessions | `ACCOUNT_MONGODB_URI`: accounts read model |
| PostgreSQL (ready) | `AUTH_POSTGRES_URI` | `ACCOUNT_POSTGRES_URI` |
| Event store | — | `EVENT_STORE_MONGODB_URI` (or `EVENT_STORE_POSTGRESQL_URI`) |

## Migrations

`apps/migration` follows the Opexa convention:

- Files: `migrations/<driver>/<unix-timestamp>-<kebab-name>.ts` exporting `up` / `down`.
- Applied in timestamp order; tracked **in the database** (`_migrations` collection/table), not a local file.
- Locked during a run (Mongo lock document / Postgres advisory lock).
- `down` reverts only the latest applied migration.
- Migrations are immutable and idempotent; Postgres SQL must match the Drizzle schema in `*.postgres.ts`.

See the `database-migration` skill for commands.
