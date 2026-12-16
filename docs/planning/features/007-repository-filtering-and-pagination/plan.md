# 007 — Repository filtering and pagination: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

A filter is parsed once in the driver-free core package into an expression tree; each driver only
translates operators, so semantics and guards live in one place. Keyset pagination (`connection()`) is
built once on `findMany` and ordered by the time-ordered id. One shared contract suite runs on every
driver. Follows [ADR 0005](../../../adr/0005-repository-pattern-mongo-and-postgres.md) and
[ADR 0008](../../../adr/0008-generalized-filters-and-keyset-pagination.md); operator table, semantics and
the scaling checklist: [repository-filtering-and-scaling.md](../../../guides/repository-filtering-and-scaling.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Filter parsing, guards (`MAX_IN_VALUES`, `MAX_FILTER_DEPTH`) | `packages/repository/src/libs/filter.ts` | new |
| Keyset pages, cursors, `InvalidCursorError`, `MAX_PAGE_SIZE` | `packages/repository/src/libs/connection.ts`, `types.ts` | new |
| In-memory driver | `packages/repository/src/libs/in-memory.repository.ts` | reused, extended |
| Contract suite | `packages/repository/src/testing/repository.contract.ts` | new |
| MongoDB driver (`maxTimeMS`, `readPreference`) | `packages/mongodb-repository/src/libs/mongoose.repository.ts` | reused, extended |
| PostgreSQL driver, pool `statement_timeout` | `packages/postgresql-repository/src/libs/drizzle.repository.ts`, `config.ts` | reused, extended |
| `INVALID_CURSOR` → HTTP 400 | `packages/nestjs-infra/src/libs/filters/all-exceptions.filter.ts` | reused |
| First users | `apps/account/src/features/account/account.service.ts` (`GET /accounts`), `apps/report/src/features/report/report.service.ts` (`GET /reports/audit`) | changed |

## Data and events

- **Data:** migrations `apps/migration/migrations/mongo/1797388920-account-keyset-pagination-index.ts` and
  `apps/migration/migrations/postgres/1797388920-byte-order-text-columns.ts`; index shapes in
  [design.md](design.md#data-model).
- **Domain events (Arque):** none.
- **Async events (Kafka):** none.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Client sends a bad cursor | Wrong shape: `400` from request validation; right shape but not an id: `InvalidCursorError` → `400 INVALID_CURSOR` | Client error; restart from page 1 |
| Filter too large, too deep, unknown operator or ambiguous `null` | Thrown before any database call | Caller bug, visible immediately; never a silent wrong answer |
| Slow query | Stopped after 10 s (Mongo `maxTimeMS`, Postgres `statement_timeout`) | Frees the connection; the request fails with 500 and is logged |
| Empty or malformed `POSTGRES_STATEMENT_TIMEOUT_MS` | Falls back to 10 s (`positiveIntegerOr`) | A typo can never disable the limit |
| `contains` on a large set | Full scan | Documented as scan-only; use a search index when needed |

## Acceptance criteria → tests

Contract cases live in `packages/repository/src/testing/repository.contract.ts` and run through
`packages/repository/src/libs/in-memory.repository.spec.ts` and
`packages/mongodb-repository/src/libs/mongoose.repository.spec.ts`. The PostgreSQL run
(`packages/postgresql-repository/src/libs/drizzle.repository.spec.ts`) is `describe.skip` with its fixture
commented out while MongoDB is active: **manual** (enable once, `pnpm test:postgres`).

| AC | Test |
|---|---|
| AC1 | partly: `packages/repository/src/testing/repository.contract.ts` ("findOne / findMany filter by equality…", "range operators…", "or / and groups…", "text compares and sorts in byte order"); the PostgreSQL run is skipped |
| AC2 | `packages/repository/src/testing/repository.contract.ts` ("rejects values whose meaning would differ between databases") |
| AC3 | `packages/repository/src/testing/repository.contract.ts` ("contains is a case-insensitive literal substring", "startsWith is a case-sensitive literal prefix") |
| AC4 | `packages/repository/src/testing/repository.contract.ts` ("connection pages newest-first with stable cursors and no duplicates"); `apps/account/tests/app/get-accounts.spec.ts`, `apps/report/tests/app/get-reports-audit.spec.ts` |
| AC5 | partly: `packages/repository/src/testing/repository.contract.ts` (`InvalidCursorError`); `apps/account/tests/app/get-accounts.spec.ts` sends a cursor that fails request validation, so `400 INVALID_CURSOR` over HTTP is not asserted |
| AC6 | `packages/repository/src/testing/repository.contract.ts` ("count can be capped") |
| AC7 | `packages/repository/src/testing/repository.contract.ts` ("guards against pathological filters", "unknown filter operators are rejected") |
| AC8 | not covered: no automated check that the list query reads only the `(status, id)` index range |

AC8 relies on the `(status, id)` indexes in [design.md](design.md#data-model): a status page with a cursor must
read only the matching index range, never the whole collection or table. Check it today with `explain()` /
`EXPLAIN` on each database.

## Tasks

- [x] `normalizeFilter` with word operators, nested `and`/`or`, escaping and input guards
- [x] `connection()` keyset pages and capped `count()`
- [x] Contract suite on in-memory, MongoDB and PostgreSQL (PGlite)
- [x] Byte-order text columns and `(status, id)` indexes (migrations `1797388920-*`)
- [x] Query timeouts on both drivers; `createMany`; Mongo `readPreference` for read models
- [x] `GET /accounts` and `GET /reports/audit` on cursor pages
- [ ] Add test for AC1: run the PostgreSQL contract suite (enable it, or run it in CI)
- [ ] Add test for AC5: a 22-character cursor that is not an id gets `400 INVALID_CURSOR` over HTTP
- [ ] Add test for AC8: an automated `explain()` / `EXPLAIN` check of the account list query

## Risks and follow-ups

- The PostgreSQL contract run is off by default, so a PostgreSQL regression is not caught by `pnpm test`.
  Follow-up: run it in CI ([010](../010-deployment-and-environments/spec.md)).
- AC8 has no automated check; an index that stops matching the query would go unnoticed.
- Concurrent inserts while paging are not exercised by a test (AC4 covers paging over a fixed set).
- The MongoDB `maxTimeMS` limit has no test; only the PostgreSQL timeout setting does
  (`packages/postgresql-repository/src/libs/config.spec.ts`).
- PostgreSQL read replicas are not built (scaling guide, "Horizontal").
- The PostgreSQL repository returns `undefined` where a column is `null`, while MongoDB returns `null`, so a
  cleared field (for example a removed phone number) reads differently per driver. Fix: keep `null` and add
  a contract test for it.
