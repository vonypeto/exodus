# EPIC-002 — Repository filtering and scale

- **Status:** done
- **Owner:** platform · **Updated:** 2026-12-16
- **Goal:** services query data through one repository API whose filters and pages behave identically on
  in-memory, MongoDB and PostgreSQL, and stay fast at millions of rows.
- **Out of scope:** full-text search, array-field filters, PostgreSQL read replicas (added when needed).

## Stories

### 002.1 — Generalized filters

- **Status:** done

**Acceptance criteria**

1. **Given** any repository **When** I filter with `equal`, `notEqual`, `in`, `notIn`, ranges, `startsWith`,
   `contains`, nested `and`/`or` **Then** all three drivers return the same rows.
2. **Given** a filter whose meaning would differ per database (`null` in `in`, `null` range, non-array `in`)
   **When** I query **Then** it is rejected with a clear error.
3. **Given** user input in `startsWith`/`contains` **When** it contains regex or LIKE characters **Then** they
   match literally.

**Tests:** `packages/repository/src/testing/repository.contract.ts` (run by every driver's spec)

### 002.2 — Cursor pagination and capped counts

- **Status:** done

**Acceptance criteria**

1. **Given** rows inserted while paging **When** I follow `endCursor` **Then** no row is skipped or repeated.
2. **Given** a tampered cursor **When** I use it **Then** `InvalidCursorError` (HTTP `400 INVALID_CURSOR`).
3. **Given** `count(filter, { limit })` **Then** counting stops at `limit`.

### 002.3 — Index-backed at scale

- **Status:** done

**Acceptance criteria**

1. **Given** the account list query **Then** MongoDB uses `{ status: 1, _id: -1 }` and PostgreSQL `(status, id)`.
2. **Given** PostgreSQL text columns **Then** they are `COLLATE "C"`, so ordering, ranges and prefixes use indexes
   and match MongoDB's byte order.
3. **Given** a slow query **Then** it is cut off (MongoDB `maxTimeMS`, PostgreSQL `statement_timeout`, 10 s).

## Technical analysis

- **Where:** `@exodus/repository` (`normalizeFilter`, `findConnection`, contract tests),
  `@exodus/mongodb-repository`, `@exodus/postgresql-repository`.
- **Data:** migrations `1797388920-*` (Mongo keyset index; Postgres `COLLATE "C"` + `(status, id)`).
- Details and the scaling checklist: [guides/repository-filtering-and-scaling.md](../../guides/repository-filtering-and-scaling.md),
  [ADR 0008](../../adr/0008-generalized-filters-and-keyset-pagination.md).

```mermaid
sequenceDiagram
    participant S as Query service
    participant R as Repository (any driver)
    participant F as normalizeFilter
    participant DB as Database
    S->>R: connection({ status }, { first: 20, after })
    R->>F: parse filter (validate, escape)
    F-->>R: expression tree
    R->>DB: WHERE status = ? AND id < cursor ORDER BY id DESC LIMIT 21
    DB-->>R: 21 rows (index range scan)
    R-->>S: 20 edges + hasNextPage + endCursor
```
