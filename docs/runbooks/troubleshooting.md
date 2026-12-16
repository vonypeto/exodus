# Runbook: troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Rollup: `"X" is not exported by …` for an interface/type | SWC emits decorator metadata for a type-only import used in a decorated constructor/method | Change to `import type { X }` |
| Bundle starts but DI fails / `Nest can't resolve dependencies` with `Object` | Decorator metadata not emitted | Build must use `tsconfig.base.json` (`emitDecoratorMetadata`), as `tools/rollup/service.config.mjs` does |
| `TypeError: Redlock is not a constructor` in a bundle | CJS default-import interop | Keep `output.interop: 'auto'` in the rollup config |
| Jest: `Cannot use import statement outside a module` in `node_modules` | ESM-only dependency | Add it to `transformIgnorePatterns` in `jest.config.js` |
| Jest: `A dynamic import callback was invoked without --experimental-vm-modules` | PGlite (Postgres tests) | `pnpm test:postgres` |
| First test run hangs ~1 min | `mongodb-memory-server` downloading `mongod` | Wait once; cached in `~/.cache/mongodb-binaries` |
| `401 invalid or expired token` on account service | Wrong `AUTH_JWKS_URL`/issuer/audience, or auth restarted with an ephemeral key | Set `AUTH_JWT_PRIVATE_KEY`; check the three `AUTH_*` values match |
| `429 Too Many Requests` on login | Throttling (5 failures / 15 min / identifier) | Wait `Retry-After` seconds or delete `auth:login-failures:<id>` in Redis (dev) |
| Register returns `503 REGISTRATION_UNAVAILABLE` (can take ~30 s while the producer retries) | `MemberRegistered` could not be published (Kafka down); the credential was rolled back | Check `KAFKA_BROKERS` and broker health; retry. A log `registration cancel failed, needs cleanup: account=<id>` means delete that credential by id |
| App mode does not finish starting (`service started` never logged) | The Kafka producer connects at startup (auth and account app modes) | Start the brokers (`pnpm infra:up`) or fix `KAFKA_BROKERS` |
| A suspension did not block sign-in, admin got `500` | `AccountStatusChanged` dispatch failed after the status changed | Repeat the same `PATCH /accounts/:id/status`: it re-sends the event |
| An async-event consumer keeps restarting, its lag grows | A handler throws on every attempt (it is retried forever) | Find `will be retried` in the logs; fix the cause, or make the handler catch that permanent error and return |
| `GET /accounts/me` is `404` right after register | The account consumer has not processed `MemberRegistered` yet (or `account-asyncevent` is not running) | Check the `account` `--mode asyncevent` workload and its consumer lag |
| `/accounts/me` lags after register | Projection hasn't processed the event yet | Service falls back to the aggregate; check the projection process is running |
| `migrations are locked` | A previous run crashed holding the lock | Mongo: delete `_migrations/__lock__`; Postgres: the advisory lock drops with the session |
| Kafka clients connect then hang | Wrong advertised listener | Host processes use `localhost:919N`; containers use `redpanda-N:9092` |
| Jest: `Missing required sub-document 'driver' in the client metadata document` | MongoDB driver 7 (Mongoose 9) handshake inside Jest | Keep Mongoose 8 / driver 6 (EPIC-004) |
| Every aggregate load times out (`Server selection timed out` in `findLatestSnapshot`) | Snapshot read required a secondary | Fixed: `secondaryPreferred` (single-node replica sets work) |
| Integration test gets `400 {"statusCode":400,"message":"Bad Request"}` on a valid JSON body | Several Nest apps running at once in one Jest worker; body-parser sees an aborted stream | `maxConcurrency: 1` in `jest.config.js`; validate with `TEST_RETRIES=0` |
| Jest: `Must use import to load ES Module` for `@nestjs/*` | NestJS 12 is ESM-only | Listed in `ESM_ONLY_PACKAGES` in `jest.config.js` |
