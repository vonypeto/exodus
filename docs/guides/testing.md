# Testing

```bash
pnpm test                                   # every service and package (no Docker needed); not apps/web
pnpm test:web                               # the web app (Vitest), apps/web/tests
pnpm test apps/auth                         # one project
pnpm test path/to/file.spec.ts              # one file
TEST_LOGS=1 pnpm test path/to/file.spec.ts  # show application logs (e.g. the cause of a 500)
pnpm test:postgres                          # PostgreSQL suites, once enabled (PGlite needs --experimental-vm-modules)
RUN_INFRA_TESTS=1 pnpm test packages/async-event-module   # needs `pnpm infra:up` (Kafka + Redis)
```

On a small machine add `--maxWorkers=2` (each integration test boots a Nest app).

## Layers

| Layer | Where | Uses |
|---|---|---|
| Unit (pure rules) | `*.spec.ts` next to the code | nothing |
| Unit (use cases) | `*.service.spec.ts` next to the code | `InMemoryRepository`, fakes |
| Contract | `packages/*-repository/src/libs/*.spec.ts` | the same suite on in-memory, MongoDB, PostgreSQL |
| Integration | `apps/<svc>/tests/<entry-app>/` | real entry module + in-memory MongoDB |
| Migrations | `apps/migration/tests/` | real mongod / PGlite |
| Infrastructure | `packages/async-event-module/tests` | Kafka + Redis via Docker (opt-in) |
| Web | `apps/web/tests/*.test.ts(x)` (`pnpm test:web`) | Vitest + Testing Library in jsdom; `helpers/render-app.tsx` renders the whole app with real routes and guards (`renderApp`, `signInAs`) and stubs `fetch` (`mockApi`, `callsTo`) |

## Integration tests

Folders mirror the entry apps in `src/apps/`. The `app` and `async-event` folders have one `fixture.ts`;
the `<name>-projection` folders have none (auth's boots the `app` fixture, account's and report's call the
handlers directly). `setupFixture(opts?: { mocks })` takes extra provider mocks, except in report, whose
fixtures take no arguments.

```
apps/<svc>/tests/
  setup.ts                       imported first by every spec (shared MongoDB shutdown, retries)
  helpers/generate-*.ts          test-data generators (faker), e.g. generateCredential()
  app/fixture.ts                 setupFixture(): real AppModule, returns { module, request, …, teardown }
  app/<method>-<route>.spec.ts   one file per endpoint, e.g. post-accounts-register.spec.ts
  app/postgres/*.spec.ts         describe.skip twins for PostgreSQL
  async-event/fixture.ts         setupFixture(): real async-event module, returns { module, teardown }
  async-event/<event>.spec.ts    one file per consumed event, e.g. account-created.spec.ts
  <name>-projection/*.spec.ts    projection handlers, e.g. auth's account-projection.spec.ts
```

```ts
import '../setup';
import { setupFixture } from './fixture';

describe('POST /auth/login', () => {
  test.concurrent('accepts the email or the username', async () => {
    const { request, teardown } = await setupFixture();
    try {
      // arrange with generators, act over HTTP (or call the consumer service), assert
    } finally {
      await teardown();
    }
  });
});
```

- **One app per test.** `setupFixture()` boots the real entry module on a fresh, randomly named database of
  a shared in-memory replica set, so tests never share state.
- **One app at a time per worker.** `jest.config.js` sets `maxConcurrency: 1`: several Nest apps running at
  once in one worker occasionally cut request bodies off (400 from body-parser). Files still run in
  parallel across workers. Retries (`TEST_RETRIES`, default 2) are logged, never silent; run with
  `TEST_RETRIES=0` when validating.
- **Only external systems are replaced**, through `@exodus/testing` provider mocks: `arqueMocks()` (Kafka
  stream), `asyncEventDispatcherMocks()` (returns a `dispatch` mock to assert on), `asyncEventConsumerMocks()`,
  `redisMocks()`, and `createTestAccessTokens()` (signs real ES256 tokens the guard accepts).
- **Extra setup per spec** goes in a local `setupLocalFixture()` that calls `setupFixture()` and seeds data.
- **Async events:** call the consumer service directly (`module.get(Service).handleX(event)`), as Kafka would.

## Conventions

- Arrange / act / assert; one behaviour per test; names describe behaviour.
- Cheap crypto in tests (`new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 })`).
- Fakes implement the production interface (`InMemoryLoginThrottler implements LoginThrottler`).
- PostgreSQL tests stay `describe.skip` with fixtures commented while MongoDB is active; prove them by
  running an enabled copy once (see `validation.md`).
