# ADR 0007 — Domain errors and one global exception filter

- Status: accepted
- Date: 2026-12-16

## Context

Each app had its own exception filter (`account-exception.filter.ts`, `auth-exception.filter.ts`)
listing every error class with an `instanceof` chain, attached per controller with `@UseFilters`.
Every new error meant editing a filter (Open/Closed violation), and the two filters duplicated the
same mapping logic.

## Decision

- `DomainError` (in `@exodus/common`, no Nest/HTTP imports) carries a transport-neutral `kind`
  (`NOT_FOUND`, `CONFLICT`, `UNAUTHORIZED`, …), a stable `code` and an optional `headers` map.
  All error classes live next to it in `packages/common/src/errors/<domain>.ts` (`account.ts`,
  `auth.ts`, one file per domain like `common/types/<domain>.ts`) and are exported from
  `@exodus/common`, so every service and client shares the same codes.
- One `AllExceptionsFilter` in `@exodus/nestjs-infra` maps `kind` → HTTP status and responds with
  a `{ error: { code, message } }` body. It also maps `DuplicateKeyError` → 409 and
  `InvalidCursorError` → 400; `HttpException` (validation) keeps Nest's body; anything else is a 500
  without internals.
- Each HTTP entry module registers it with `providers: [AllExceptionsFilterProvider]` (`APP_FILTER`).

## Consequences

- New errors need no filter change; services stay HTTP-free.
- Clients get stable machine-readable `code`s.
- An RPC or GraphQL entry layer can map the same `kind`s its own way.
