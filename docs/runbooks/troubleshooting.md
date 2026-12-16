# Runbook: troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Test cluster pods `Evicted` / `ErrImageNeverPull` | Node low on disk: the kubelet evicts pods and deletes the locally imported images | Free disk (`docker builder prune -f`), then `pnpm deploy:k8s:test` again |
| Duplicate email accepted (201) on the test cluster | Test MongoDB restarted on emptyDir: data and the migrations' unique indexes are gone | Re-run `pnpm deploy:k8s:test` (re-applies migrations); real environments use standalone MongoDB |
| Disk fills up on a build host | Every image build adds ~1 GB of build cache | `docker builder prune -f` after test builds |
| Rollup: `"X" is not exported by …` for an interface/type | SWC emits decorator metadata for a type-only import used in a decorated constructor/method | Change to `import type { X }` |
| Bundle starts but DI fails / `Nest can't resolve dependencies` with `Object` | Decorator metadata not emitted | Build must use `tsconfig.base.json` (`emitDecoratorMetadata`), as `tools/rollup/service.config.mjs` does |
| `TypeError: Redlock is not a constructor` in a bundle | CJS default-import interop | Keep `output.interop: 'auto'` in the rollup config |
| Jest: `Cannot use import statement outside a module` in `node_modules` | ESM-only dependency | Add it to `transformIgnorePatterns` in `jest.config.js` |
| Jest: `A dynamic import callback was invoked without --experimental-vm-modules` | PGlite (Postgres tests) | `pnpm test:postgres` |
| First test run hangs ~1 min | `mongodb-memory-server` downloading `mongod` | Wait once; cached in `~/.cache/mongodb-binaries` |
| `401 invalid or expired token` on account service | Wrong `AUTH_JWKS_URL`/issuer/audience, or auth restarted with an ephemeral key | Set `AUTH_JWT_PRIVATE_KEY`; check the three `AUTH_*` values match |
| `429 Too Many Requests` on login | Throttling (5 failures / 15 min / identifier) | Wait `Retry-After` seconds or delete `auth:login-failures:<id>` in Redis (dev) |
| App mode does not finish starting (`service started` never logged) | The Kafka producer connects at startup (account app mode) | Start the brokers (`pnpm infra:up`) or fix `KAFKA_BROKERS` |
| Login `401` right after `POST /accounts/register` | Auth's account projection has not created the credential yet: `auth-projection` not running or lagging, or `account-projection` (which runs the broker) is down | Retry after a moment; check both projection workloads and their lag. Persistent for one member: look for `credential not created, identity already used` in auth's logs |
| Service exits at start with `missing config: key=…` | The key is unset, or set to an empty or blank value (`KEY=` counts as unset). `REDIS_ENDPOINT` is required wherever async events are dispatched or consumed | Set the key (`.env.sample` documents each one) |
| Service exits at start with `invalid config: key=… (expected a positive integer)` | A number key is not a whole number above 0: token lifetimes, pool sizes, `ASYNC_EVENT_CONCURRENCY` | Fix the value |
| `account` exits at start with `BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters` | The predefined admin's password is shorter than the registration rule allows | Use 12 or more characters, or leave all three `BOOTSTRAP_ADMIN_*` unset |
| Backoffice admin cannot sign in (`401`) | `BOOTSTRAP_ADMIN_*` not all set (no admin created), the account already existed with another password (bootstrap never changes it), or auth's projection has not created the credential yet | Set all three `BOOTSTRAP_ADMIN_*` and restart `account` (log `backoffice admin created`); check `auth-projection` and `account-projection` are running |
| Backoffice link missing or redirected to `/account` | Not an admin, or the page's feature flag is off | Check `/config.json` lists `admin-accounts` / `admin-reports` (`FEATURE_FLAGS` on the web container) |
| Audit log or report totals missing a change | `report-async` / `report-projection` not running, or `AuditLogged not dispatched` in account's logs | Start the workloads; a failed audit dispatch is not retried (ADR 0010) |
| A suspension did not block sign-in | Auth's projection has not processed `MemberAccountStatusChanged` yet | Same checks as above; it applies on catch-up |
| Log `AccountCreated not dispatched` | Kafka rejected the async event after the member was created (request still `201`) | Check `KAFKA_BROKERS`; re-run the side effect for that account if needed |
| An async-event consumer keeps restarting, its lag grows | A handler throws on every attempt (it is retried forever) | Find `will be retried` in the logs (handler errors and retries always go to stderr, with or without `DEBUG`); fix the cause, or make the handler catch that permanent error and return |
| `/accounts/me` lags after a change | The account projection hasn't processed the event yet | A missing row falls back to the aggregate, a stale row does not; check the `account-projection` workload is running |
| `migrations are locked` | A previous run crashed holding the lock | Mongo: delete `_migrations/__lock__`; Postgres: the advisory lock drops with the session |
| Kafka clients connect then hang | Wrong advertised listener | Host processes use `localhost:919N`; containers use `redpanda-N:9092` |
| Jest: `Missing required sub-document 'driver' in the client metadata document` | MongoDB driver 7 (Mongoose 9) handshake inside Jest | Keep Mongoose 8 / driver 6 ([feature 009](../planning/features/009-platform-upgrade/plan.md)) |
| Every aggregate load times out (`Server selection timed out` in `findLatestSnapshot`) | Snapshot read required a secondary | Fixed: `secondaryPreferred` (single-node replica sets work) |
| Integration test gets `400 {"statusCode":400,"message":"Bad Request"}` on a valid JSON body | Several Nest apps running at once in one Jest worker; body-parser sees an aborted stream | `maxConcurrency: 1` in `jest.config.js`; validate with `TEST_RETRIES=0` |
| Jest: `Must use import to load ES Module` for `@nestjs/*` | NestJS 12 is ESM-only | Listed in `ESM_ONLY_PACKAGES` in `jest.config.js` |
