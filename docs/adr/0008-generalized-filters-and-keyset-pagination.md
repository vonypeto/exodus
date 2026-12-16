# ADR 0008 — Generalized filters and keyset pagination

- Status: accepted
- Date: 2026-12-16

## Context

The repository filter supported only equality, `$in` and `$ne` (Mongo syntax), and lists used
`skip`/`limit` with a `count()` per request. Offset paging reads and discards every skipped row, and
pages shift under concurrent inserts; an exact count scans the whole match set. Neither holds at
millions of rows.

## Decision

- Use a word-based filter vocabulary (`equal`, `in`, `greaterThan`, …) plus `startsWith`, `contains` and
  nested `and`/`or`.
- Parse a filter once (`normalizeFilter` → expression tree) in `@exodus/repository`; drivers only
  translate operators. Semantics (NULL handling, empty `in`/`or`, escaping, input limits) live in one place.
- Add `connection(filter, { first, after, order })` keyset pagination ordered by the time-ordered id,
  built once on `findMany` and shared by all drivers; `count(filter, { limit })` can be capped.
- Store PostgreSQL ObjectId columns as `text COLLATE "C"` so text order equals ObjectId order and the
  primary-key index serves keyset queries.
- Add `createMany` (bulk, unordered) and Mongo `readPreference` for read models. A PostgreSQL read
  replica is deliberately not built until a service needs it (no unused options in the boilerplate).

## Consequences

- One contract suite runs on in-memory, MongoDB and PostgreSQL (PGlite) and covers every operator.
- APIs return `{ edges, pageInfo }` instead of `{ items, total }`; total counts are opt-in and capped.
- `and`/`or` become reserved field names.
- See [guides/repository-filtering-and-scaling.md](../guides/repository-filtering-and-scaling.md).
