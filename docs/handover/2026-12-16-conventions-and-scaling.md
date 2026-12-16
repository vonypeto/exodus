# Handover — Service conventions, generalized filters, scaling (2026-12-16)

- **Branch:** `feat/boilerplate-auth-account-agents` · **Author:** Claude (agent) · **Status:** ready for review

## Summary

The service layout is now consistent: entry modules in `src/apps/<mode>/`, `program.ts` + `main.ts`,
tokens/config in `libs/`, integration tests in `tests/<entry-app>/`. The repository layer gained
generalized filters (one parser, three drivers), keyset pagination and scaling options;
errors go through one global filter.

## What changed

| Area | Change | Paths |
|---|---|---|
| Layout | Entry modules moved to `src/apps/{app,async-event,account-projection}`; `src/program.ts`; one `bootstrap()` per `main.ts`; mode `async` renamed `asyncevent` | `apps/*/src`, `docker-compose.yml`, `project.json`, Dockerfiles |
| Conventions | DI tokens in `libs/tokens.ts`, options/defaults/config keys in `libs/config.ts` in every package and feature | `packages/*/src/libs`, `apps/*/src/features/*/libs` |
| Events | Publisher removed from `features/`; controllers dispatch; payload types in `@exodus/common/types/async-event/`; consumers are `<domain>-async-event.service.ts` | `apps/*/src/apps`, `packages/common` |
| Entities | Entity types live in `repositories/<feature>.repository.ts` | `apps/*/src/features/*/repositories` |
| Errors | `DomainError` (`@exodus/common`) + global `AllExceptionsFilter` (`@exodus/nestjs-infra`), `{ error: { code, message } }`; per-app filters deleted | ADR 0007 |
| Filters | `equal`, `notEqual`, `in`, `notIn`, ranges, `startsWith`, `contains`, nested `and`/`or`; `normalizeFilter` + per-driver translation; input limits | `packages/repository/src/libs/filter.ts` |
| Pagination | `connection()` keyset (cursor) on all drivers; `count(filter, { limit })`; `createMany` | `packages/repository/src/libs/connection.ts` |
| Scaling | Mongo `readPreference` + `maxTimeMS`; Postgres batched inserts, `COLLATE "C"` ids (no read replica yet) | `packages/{mongodb,postgresql}-repository` |
| CQRS | `AccountService`: commands go to the aggregate, reads to the read model (`list`, `findByIds` via `DataloaderService`); `GET /accounts` returns `{ edges, pageInfo }` | `apps/account/src/features/account` |
| Migrations | Mongo `{status:1,_id:-1}`; Postgres `COLLATE "C"` + `(status, id)` | `apps/migration/migrations/*/1797388920-*` |
| Tests | `apps/auth/tests/{setup.ts,helpers,app}`; one spec per endpoint; independent data | `apps/auth/tests`, `apps/migration/tests` |
| HTTP | helmet, CORS, keep-alive/headers timeouts in `configureHttpApp` | `packages/nestjs-infra/src/libs/http.ts` |

## How to verify

```bash
pnpm install && pnpm typecheck && pnpm test
```

Results at handover: typecheck 0 errors · lint 0 errors (11 pre-existing warnings in `packages/arque`,
untouched) · tests all passing, PostgreSQL suites skipped by design. The PostgreSQL repository contract
(18 tests) and the PostgreSQL migrations were run once on PGlite with the fixtures enabled and passed;
both bundles build; the auth bundle was smoke-tested over HTTP against a real mongod.

## Decisions

- [ADR 0007](../adr/0007-domain-errors-and-global-exception-filter.md) — domain errors + global filter.
- [ADR 0008](../adr/0008-generalized-filters-and-keyset-pagination.md) — generalized filters + keyset pagination.

## Known issues and risks

- `GET /accounts` response shape changed (`{ items, total }` → `{ edges, pageInfo }`); clients must update.
- The Postgres `COLLATE "C"` migration rewrites id columns under a lock: run it before tables are large.
- `contains` is a full scan; use it only on small or pre-filtered sets.
- The account service has no HTTP integration test yet (needs Arque + Kafka fixtures).
- Not run end to end with Kafka/Redis in Docker in this environment.

## Next steps

1. Run the stack with `pnpm infra:up` and walk the getting-started flow.
2. Add `apps/account/tests/app/` integration specs (Arque store on mongod, Kafka stream stubbed).
3. Consider a capped `totalCount` option on `GET /accounts` if the admin UI needs it.

## Environment notes

- Run migrations `1797388920-*` (Mongo and, when active, Postgres).
- Dev targets renamed: `dev:async` → `dev:asyncevent`; containers use `--mode asyncevent`.
- `EventType` was cleaned before the first deployment (deprecated ids removed, renumbered 1-3). A local
  event store created before this change holds the old ids: reset it with `docker compose down -v`.

## Update: registration on the account aggregate (ADR 0009, rewritten)

Replaces the earlier event-driven registration (`POST /auth/register` + `MemberRegistered`); the owner chose
the Opexa model. Rule of thumb: aggregate command to create/change state, projection for state another service
owns, async event for side effects.

- `POST /accounts/register` (public) and `POST /accounts` (Admin, optional `roles`) both call
  `AccountService.registerMember`: uniqueness checked against the read model, password hashed with scrypt
  (`@exodus/password-hasher`, moved out of auth), `CreateMemberAccount` on the aggregate. `MemberAccountCreated`
  carries `passwordHash`; aggregate state and read model never store it (ADR 0003).
- Auth: new `--mode projection --projections account` (`auth.projection.account`) creates credentials from
  `MemberAccountCreated` and disables/enables them from `MemberAccountStatusChanged`. Login can `401` until it
  has run. Auth's app mode no longer needs Kafka; the projection needs `EVENT_STORE_MONGODB_URI`.
- `AccountCreated` is the only async event: dispatched by the account controller to `[AsyncEventContexts.Account]`,
  a failed dispatch is logged.
- Removed: `POST /auth/register`, `cancelRegistration`, `RegistrationUnavailableError`, `MemberRegistered`,
  `AccountStatusChanged`, `*AsyncEventTargets`, `AsyncEventContexts.Auth`, auth's `asyncevent` mode.
- Deployment: compose `auth-async` → `auth-projection`; root `Dockerfile` (targets `service`, `migration`)
  replaces the per-app Dockerfiles; Helm charts `apps/{auth,account,migration}/helm` + `deploy/helm/exodus-lib`;
  `deploy/k8s/test/`; `tools/e2e/smoke.sh`.
- Tests: `apps/account/tests/app/post-accounts-register.spec.ts`, `post-accounts.spec.ts`,
  `apps/auth/tests/account-projection/account-projection.spec.ts`.
- Open: `apps/auth/project.json` still has `dev:asyncevent` (mode removed) and no `dev:projection` target.
- Upgrade path: Opexa's reservation pattern for race-free uniqueness. No DataLoader (REST, no N+1).
