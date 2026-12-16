# EPIC-003 — Integration test coverage

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Goal:** every HTTP endpoint, async-event consumer and projection is covered by an integration test that
  runs the real Nest module without Docker.
- **Out of scope:** end-to-end tests against real Kafka/Redis (EPIC-005), load tests.

## Stories

### 003.1 — Shared test kit

- **Status:** done

**Acceptance criteria**

1. **Given** any service **When** a fixture needs MongoDB **Then** `@exodus/testing` provides one in-memory replica
   set per spec file and a fresh database per test.
2. **Given** a module that connects to Kafka, Redis or a remote JWKS **When** it is tested **Then** ready-made
   provider mocks replace only those connections (`arqueMocks`, `asyncEventDispatcherMocks`,
   `asyncEventConsumerMocks`, `redisMocks`, `createTestAccessTokens`).

### 003.2 — Fixtures per entry app

- **Status:** in progress

**Acceptance criteria**

1. **Given** `apps/<svc>/tests/<entry-app>/fixture.ts` **Then** it exports `setupFixture(opts?: { mocks })` that
   boots the real entry module and returns `{ module, request?, teardown }`.
2. **Given** a spec **Then** it imports `'../setup'`, calls `setupFixture()` inside each `test.concurrent`, and
   tears down in `finally`.

### 003.3 — Coverage

- **Status:** in progress

| Entry app | Specs |
|---|---|
| auth `app` | health, login, refresh, logout, me, JWKS |
| auth `account-projection` | created (sign-in works, replay-safe), status changed (suspend revokes, reactivate restores) |
| account `app` | `POST /accounts/register`, `POST /accounts`, `GET /accounts/me`, `GET /accounts`, `PATCH /accounts/:id/status` |
| account `async-event` | `AccountCreated` |
| account `account-projection` | created, profile updated, status changed |

## Technical analysis

```mermaid
sequenceDiagram
    participant T as Spec (test.concurrent)
    participant F as setupFixture()
    participant M as Nest TestingModule (real AppModule)
    participant DB as In-memory MongoDB (replica set)
    T->>F: setupFixture({ mocks })
    F->>DB: fresh database URI
    F->>M: override ConfigService, Kafka/Redis/JWKS providers
    F-->>T: { module, request, dispatch, signAccessToken, teardown }
    T->>M: HTTP request / consumer call
    M->>DB: real repositories and event store
    T->>T: assert response, DB state, dispatched events
    T->>F: teardown()
```

## Risks

- Several Nest apps in one Jest worker at once occasionally cut request bodies off (root cause not
  isolated; client keep-alive and helmet ruled out). `maxConcurrency: 1` removes it; production runs one
  app per process. Revisit if it appears with a single app.

- Each test boots a Nest app: keep `--maxWorkers` low on small machines (see `docs/guides/validation.md`).
