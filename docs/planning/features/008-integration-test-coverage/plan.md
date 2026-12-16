# 008 — Integration test coverage: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

`@exodus/testing` provides one in-memory MongoDB replica set per Jest worker (a random database per
fixture), provider mocks for Kafka, Redis and the JWKS, and real ES256 test tokens. Each entry app's
`tests/<entry-app>/fixture.ts` boots the real entry module with those overrides. How to write a spec:
[testing.md](../../../guides/testing.md); proof rules: [validation.md](../../../guides/validation.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Test kit (`startMongoMemoryServer`, `arqueMocks`, `asyncEventDispatcherMocks`, `asyncEventConsumerMocks`, `redisMocks`, `createTestAccessTokens`) | `packages/testing/src/libs/` | new |
| Shared setup (retries, mongod shutdown) | `apps/{auth,account,report}/tests/setup.ts` | new |
| Fixtures | `apps/auth/tests/app/fixture.ts`, `apps/account/tests/{app,async-event}/fixture.ts`, `apps/report/tests/{app,async-event}/fixture.ts` | new |
| Generators | `apps/*/tests/helpers/generate-*.ts` | new |
| Jest config (`maxConcurrency: 1`, ESM transforms) | `jest.config.js` | changed |
| Web tests (Vitest) | `apps/web/tests/*.test.{ts,tsx}`, `apps/web/tests/setup.ts`, `apps/web/tests/helpers/render-app.tsx`, `apps/web/vite.config.ts` | new |

## Data and events

None.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Several Nest apps run at once in one worker | Request bodies occasionally cut off (400 from body-parser) | `maxConcurrency: 1`; files still run in parallel across workers |
| A test is flaky | Retried up to `TEST_RETRIES` (default 2), first error logged | Never silent; validate with `TEST_RETRIES=0` |
| First run on a new machine | `mongod` (~80 MB) is downloaded, ~1 min | Once; cached afterwards |
| Small machine | Each test boots a Nest app | Run with `--maxWorkers=2` |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | `pnpm test` over `apps/*/tests/**/*.spec.ts`; `checks` job in `.github/workflows/ci.yaml` (manual-only) |
| AC2 | not covered: no dedicated test; every `test.concurrent` spec relies on it |
| AC3 | partly: `apps/account/tests/app/post-accounts-register.spec.ts` asserts the `AccountCreated` dispatch; no test checks that only the broker, cache and key-set connections are replaced |
| AC4 | partly: the HTTP specs in the table below; gaps listed under it |
| AC5 | partly: the projection and async-event specs below; `AccountCreated` redelivery not tested |
| AC6 | `apps/web/tests/forms.test.tsx` ("shows field errors and does not submit when empty") |
| AC7 | `apps/web/tests/routes.test.tsx` ("backoffice guard: visitor to /login; member or flag off to /account…") |
| AC8 | `apps/web/tests/lib.test.ts` ("on 401 refreshes once, even for parallel requests…") |
| AC9 | `apps/web/tests/lib.test.ts` ("a failed refresh signs out…") |

**Coverage today** (test files under `apps/*/tests/`):

| Service / entry app | Spec files |
|---|---|
| auth `app` | `get-health`, `post-auth-login`, `post-auth-refresh`, `post-auth-logout`, `get-auth-me`, `get-well-known-jwks`; `postgres/post-auth-login` (`describe.skip`) |
| auth `account-projection` | `account-projection` (created: sign-in works, replay changes nothing; suspension revokes, reactivation restores) — boots the auth `app` fixture |
| account `app` | `post-accounts-register`, `post-accounts`, `get-accounts-me`, `get-accounts`, `patch-accounts-status`, `patch-delete-accounts-id` (`PATCH` and `DELETE /accounts/:id`), `admin-bootstrap` |
| account `async-event` | `account-created` |
| account `account-projection` | `account-projection` (created + replay, profile updated, status changed) — calls handlers on an `InMemoryRepository`, no module |
| report `app` | `get-reports-accounts-summary`, `get-reports-audit` |
| report `async-event` | `audit-logged` (stored once on redelivery) |
| report `account-projection` | `account-projection` (created, status changed) — calls handlers directly, no module |
| migration | `mongo-migrations`; `postgres-migrations` (`describe.skip`) |
| web (`apps/web/tests/`, Vitest) | `lib` (API client, error messages, labels, flags), `styles` (token contrast), `routes` (shell, guards, session end), `account`, `forms` (sign in, register, create form), `backoffice` (accounts and reports pages) |

**Still missing:**

- HTTP: `PATCH /accounts/me`, `GET /accounts/:id`, `GET /health` on account and report.
- Consumers: a redelivered `AccountCreated` (account `async-event`).
- Projections: account and report handlers are not tested through their real projection module.
- Web: a registration that signs in and lands on `/account`, the sign-out request, the nav links per flag,
  `loadConfig`, and "Load more" on both backoffice pages.
- PostgreSQL twins exist only for auth login and migrations, both skipped.

## Tasks

- [x] Shared test kit in `@exodus/testing`
- [x] Fixtures for every entry app that has HTTP or consumers (auth `app`; account `app`, `async-event`;
  report `app`, `async-event`)
- [x] Specs listed in "Coverage today"
- [x] Web test runner and first tests
- [x] Web tests for the register form, account page and backoffice pages
- [ ] Specs for `PATCH /accounts/me`, `GET /accounts/:id`, account and report `GET /health`
- [ ] `AccountCreated` redelivery spec
- [ ] Decide on projection-module fixtures for account and report (spec open question)
- [ ] Report fixtures accept `opts.mocks` like the others
- [ ] Add test for AC2: two concurrent tests with the same data see only their own
- [ ] Add test for AC3: a fixture replaces only the broker, cache and key-set providers

## Risks and follow-ups

- The body cut-off under concurrent apps has no isolated root cause; revisit if it appears with one app.
- AC2 has no direct test; a fixture that reused a database would only show up as flaky specs.
- PostgreSQL specs are skipped by default, so they rot unless run on purpose
  ([007](../007-repository-filtering-and-pagination/plan.md)).
- CI is manual-only, so nothing runs these tests automatically yet
  ([010](../010-deployment-and-environments/spec.md)).
