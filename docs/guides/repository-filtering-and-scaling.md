# Repository filtering, pagination and scaling to millions of rows

Every repository (`MongooseRepository`, `DrizzleRepository`, `InMemoryRepository`) implements the same
`Repository<T>` from `@exodus/repository`, and the shared contract tests
(`packages/repository/src/testing/repository.contract.ts`) prove they behave the same. Services never see
a driver.

## Filter syntax (all drivers)

```ts
// Plain value or null = equality ("null" also matches a missing field)
await accounts.findMany({ status: AccountStatus.ACTIVE, deletedAt: null });

// Operators; several on one field are ANDed
await accounts.findMany({
  createdAt: { greaterThanOrEqual: from, lesserThan: to },
  roles: { in: [AccountRole.Admin, AccountRole.Member] },
  status: { notIn: [AccountStatus.DELETED] },
  username: { startsWith: 'ada' },     // index-friendly prefix
  email: { contains: 'example' },       // case-insensitive, full scan
});

// Nested logic
await accounts.findMany({
  status: AccountStatus.ACTIVE,
  or: [{ email: { startsWith: 'ada' } }, { username: { startsWith: 'ada' } }],
});
```

| Operator | MongoDB | PostgreSQL | Uses an index? |
|---|---|---|---|
| value / `equal` | `$eq` | `=` / `IS NULL` | yes |
| `notEqual` | `$ne` | `<> OR IS NULL` | no (low selectivity) |
| `in` / `notIn` | `$in` / `$nin` | `IN` / `NOT IN OR IS NULL` | `in` yes |
| `greaterThan`… `lesserThanOrEqual` | `$gt` `$gte` `$lt` `$lte` | `>` `>=` `<` `<=` | yes (range) |
| `startsWith` | `/^prefix/` | `LIKE 'prefix%'` (`COLLATE "C"`) | yes (range) |
| `contains` | `/text/i` | `ILIKE '%text%'` | **no**: scan (case-insensitive for ASCII letters on every driver) |
| `and` / `or` | `$and` / `$or` | `AND` / `OR` | per branch |

Semantics are identical everywhere (the contract suite proves it on in-memory, MongoDB and PostgreSQL):

- `notEqual`/`notIn` also match missing fields; `in: []` and `or: []` match nothing; `and: []` matches all.
- `null` is only allowed in `equal`/`notEqual` (and as the plain-value shorthand). `null` inside
  `in`/`notIn`, or with a range operator, is rejected: SQL would silently give different answers.
- Text compares and sorts **byte-wise** (uppercase before lowercase): MongoDB's binary order and
  PostgreSQL `COLLATE "C"`, whatever the database locale.
- Sorting puts missing values **first ascending, last descending** (MongoDB's order; the PostgreSQL
  driver adds `NULLS FIRST/LAST`).
- `limit` of 0 or below returns nothing (MongoDB would treat 0 as unlimited; every driver guards it).
- Sorting adds `NULLS FIRST/LAST` only for nullable PostgreSQL columns, so NOT NULL keys (ids,
  cursors) keep using a plain B-tree index for `ORDER BY`.
- Array fields (e.g. `roles`) are not filterable yet: element matching differs between MongoDB and SQL.
- User input is always escaped, so `startsWith`/`contains` can never become a regex or `LIKE` pattern.

Guards against pathological input: at most `MAX_IN_VALUES` (1 000) values per `in`/`notIn` and
`MAX_FILTER_DEPTH` (8) levels of `and`/`or`. Unknown operators throw instead of being silently ignored.
`and`/`or` are reserved keys: entities must not have fields with those names.

## Pagination: `connection()` (keyset), not `skip`

```ts
const page = await accounts.connection({ status: 'ACTIVE' }, { first: 20, after: cursor, order: 'desc' });
// { edges: [{ node, cursor }], pageInfo: { hasNextPage, endCursor } }  (GraphQL Relay shape)
```

- Ordered by `id`. ObjectIds start with a millisecond timestamp, so `desc` = newest first.
- Page N costs the same as page 1: `id < cursor ORDER BY id DESC LIMIT first+1`. Offset paging
  (`skip`) reads and discards every skipped row, and shifts when rows are inserted (duplicates/gaps).
- No `count()` per request: `first + 1` rows tell whether there is a next page.
- `first` is clamped to `MAX_PAGE_SIZE` (100). Cursors are opaque (base64url of the id); a bad cursor
  is `InvalidCursorError` → HTTP 400 `INVALID_CURSOR`.

## Scaling checklist

### Vertical (one bigger database) — make every query index-backed

1. **One index per query shape.** Equality fields first, then the sort/cursor field:
   `GET /accounts?status=…` pages by id → Mongo `{ status: 1, _id: -1 }`, Postgres `(status, id)`.
   Declare it in the repository factory *and* in a timestamped migration.
2. **Byte-order text in PostgreSQL.** Every text column is `text COLLATE "C"` (migration
   `1797388920-byte-order-text-columns`), so `ORDER BY id`, `id < cursor` and `email LIKE 'ada%'` use the
   column indexes. New tables must declare text columns the same way.
3. **Avoid unbounded work.** Capped `count(filter, { limit: 10_000 })` for badges; `contains` only on
   small or pre-filtered sets (otherwise use Atlas Search / Postgres `pg_trgm` / a search service).
4. **Timeouts.** MongoDB queries carry `maxTimeMS` (`queryTimeoutMs`, default 10 s); the PostgreSQL pool
   sets `statement_timeout` (`POSTGRES_STATEMENT_TIMEOUT_MS`, default 10 s).
5. **Bulk writes.** `createMany` (unordered `insertMany` / batched multi-row `INSERT … ON CONFLICT DO
   NOTHING`) for imports and projection rebuilds.
6. **Pool size** per pod: `MONGODB_POOL_SIZE` / `POSTGRES_POOL_SIZE`; total connections =
   pods × pool size must stay under the server limit (use PgBouncer for many pods).

### Horizontal (more machines)

1. **Read replicas.** Read models tolerate lag (they are rebuilt from events):
   - MongoDB: `readPreference: 'secondaryPreferred'` (the account read model uses it).
   - PostgreSQL: not built in. When needed, add a replica connection (e.g. `POSTGRES_READ_URI` +
     `PostgresTokens.ReadDatabase` in `PostgresDatabaseModule`, falling back to the primary) and route
     only read-model reads to it, with a contract test.
   Keep `primary` for data used in compare-and-set or read-after-write (credentials, sessions).
2. **Stateless services.** Scale `--mode app` pods freely; `--mode asyncevent` consumers up to the
   topic's partition count; one projection consumer group per projection.
3. **Sharding (MongoDB).** ObjectIds are time-ordered, so a *ranged* shard key on `_id` sends every insert
   to one shard. Use a hashed key (`{ _id: 'hashed' }`) or a compound key led by a high-cardinality field
   (e.g. `{ account: 'hashed' }` for per-account data). Keyset queries then fan out, so keep them
   filtered by the shard key where possible.
4. **Partitioning (PostgreSQL).** For append-heavy tables (sessions, audit) use declarative
   partitioning by time (`PARTITION BY RANGE (created_at)`) and drop old partitions instead of deleting
   rows; for multi-node, Citus with a distribution column.
5. **Separate stores per service.** Each service owns its database, so they scale independently.

## Adding a new query

1. Express it with `Filter<T>` (no driver code in services).
2. Add/adjust the index in the repository factory and in a new migration (never edit an applied one).
3. If it needs new filter semantics, add the operator to `normalizeFilter`, each driver's translation and
   a contract test: all three implementations must pass.
