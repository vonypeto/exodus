# 007 — Repository filtering and pagination: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

Services see only `Repository<T>`; filter parsing and keyset paging are shared, drivers only translate.

```mermaid
flowchart TB
    S["Service<br/>(account, report, auth)"] -->|"Repository of T: findMany, connection, count"| R
    subgraph R["@exodus/repository (driver-free)"]
        F["normalizeFilter<br/>validate, escape, guards"]
        C["connection()<br/>keyset pages, cursors"]
        M["InMemoryRepository"]
    end
    R --> MG["@exodus/mongodb-repository<br/>MongooseRepository: maxTimeMS, readPreference"]
    R --> PG["@exodus/postgresql-repository<br/>DrizzleRepository: statement_timeout, COLLATE C"]
    MG --> MDB[("MongoDB")]
    PG --> PDB[("PostgreSQL")]
    T["repository.contract.ts<br/>one suite, every driver"] -.-> M
    T -.-> MG
    T -.-> PG
```

## Flows

```mermaid
sequenceDiagram
    participant C as Admin client
    participant A as account app
    participant R as Repository (any driver)
    participant DB as Database
    C->>A: GET /accounts?status=ACTIVE&first=20&after={cursor}
    A->>R: connection({ status }, { first: 20, after, order: 'desc' })
    R->>R: decode cursor (bad → InvalidCursorError), normalizeFilter
    R->>DB: status = ? AND id below cursor ORDER BY id DESC LIMIT 21
    DB-->>R: up to 21 rows (index range scan)
    R-->>A: 20 edges + pageInfo { hasNextPage, endCursor }
    A-->>C: 200 { edges, pageInfo }
    Note over C,A: 22 characters that do not decode to an id → 400 INVALID_CURSOR, other shapes → 400 validation
```

## Contracts

Full operator table and semantics: [repository-filtering-and-scaling.md](../../../guides/repository-filtering-and-scaling.md).

**Repository call**

```ts
await accounts.findMany({ status: 'ACTIVE', or: [{ email: { startsWith: 'ada' } }, { username: { startsWith: 'ada' } }] });
const page = await accounts.connection({ status: 'ACTIVE' }, { first: 20, after, order: 'desc' });
await accounts.count({ status: 'ACTIVE' }, { limit: 10_000 });
```

```json
{ "edges": [{ "node": { "id": "…" }, "cursor": "…" }], "pageInfo": { "hasNextPage": true, "endCursor": "…" } }
```

Limits: `first` 1–100 (default 20), 1 000 values per `in`/`notIn`, 8 levels of `and`/`or`.

**Configuration**

| Key | Default | Effect |
|---|---|---|
| `MONGODB_POOL_SIZE` / `POSTGRES_POOL_SIZE` | 10 | Connections per pod |
| `POSTGRES_STATEMENT_TIMEOUT_MS` | 10000 | Server-side limit per statement; invalid values fall back to the default |
| `queryTimeoutMs` (MongoDB repository option) | 10000 | `maxTimeMS` on every query |

## UI

None: no user interface.

## Data model

| Store | Index / column | Migration |
|---|---|---|
| MongoDB `account.accounts` | `{ status: 1, _id: -1 }` (`status_1__id_-1`), replaces `status_1_createdAt_-1` | `1797388920-account-keyset-pagination-index` |
| PostgreSQL `accounts` | `accounts_status_id_idx (status, id)`, replaces `(status, created_at)` | `1797388920-byte-order-text-columns` |
| PostgreSQL `credentials`, `sessions`, `accounts` | text columns `COLLATE "C"` (byte order = ObjectId order) | `1797388920-byte-order-text-columns` |
