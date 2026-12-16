# 002 — Sign-in and sessions: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

The auth service owns credentials and sessions ([ADR 0003](../../../adr/0003-auth-owns-credentials.md)). Sign-in
checks a Redis failure counter, verifies the scrypt hash (a dummy hash for unknown identifiers), stores a session
and signs an ES256 access token; other services verify it with `@exodus/auth-guard` against auth's JWKS
([ADR 0004](../../../adr/0004-es256-jwt-with-jwks.md)). Refresh tokens are opaque, hashed at rest and rotated with
a compare-and-set; reuse revokes the session family. Token formats, rotation states and the threat model:
[architecture/auth.md](../../../architecture/auth.md). Web token handling: [guides/frontend.md](../../../guides/frontend.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Routes | `apps/auth/src/apps/app/controllers/auth.controller.ts`, `jwks.controller.ts` | — |
| Input rules | `apps/auth/src/apps/app/dto/auth.dto.ts` | — |
| Use cases | `apps/auth/src/features/auth/auth.service.ts` (`login`, `refresh`, `logout`, `me`) | `disableAccount` used by 003 |
| Failure counter | `apps/auth/src/features/login-throttle/` (`RedisLoginThrottler`; in-memory in tests) | — |
| Tokens | `apps/auth/src/features/token/` (`token.service.ts`, `refresh-token.ts`, `libs/config.ts`) | — |
| Sessions | `apps/auth/src/features/session/repositories/` | — |
| Token check in every service | `packages/auth-guard/src/libs/` (`JwtAuthGuard`, `forRemoteJwks`) | shared by all services |
| Hashing | `packages/password-hasher/src/libs/` | shared with 001 |
| Errors | `packages/common/src/errors/auth.ts` | shared |
| Web | `apps/web/src/routes/login.tsx`, `__root.tsx` (sign out), `index.tsx` (landing by role), `apps/web/src/features/auth/login-form.tsx`, `auth-api.ts`, `apps/web/src/lib/session.ts`, `api.ts` | — |

## Data and events

- **Data:** auth `sessions` (fields in [design.md](design.md#data-model)); reads and rehashes `credentials`
  ([001](../001-member-registration/design.md#data-model)). Migrations:
  `apps/migration/migrations/mongo/1797388800-create-auth-indexes.ts`, `apps/migration/migrations/postgres/1797388800-create-auth-tables.ts`.
  Redis key `auth:login-failures:<identifier>`.
- **Config:** `AUTH_JWT_PRIVATE_KEY` (required in production), `AUTH_JWT_KEY_ID`, `AUTH_JWT_ISSUER`,
  `AUTH_JWT_AUDIENCE`, `AUTH_ACCESS_TOKEN_TTL_SECONDS`, `AUTH_REFRESH_TOKEN_TTL_SECONDS`; other services
  `AUTH_JWKS_URL`.
- **Domain events (Arque):** none.
- **Async events (Kafka):** none.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Redis unavailable | Sign-in fails with a server error (the counter cannot be read) | Fails closed: no unthrottled guessing; refresh and token checks keep working |
| Credential not projected yet | `401 INVALID_CREDENTIALS` | Brief after registering ([001](../001-member-registration/plan.md#failure-modes)) |
| Two refreshes with one token | Compare-and-set lets one rotate; the other gets `401` and the family is revoked | Treated like reuse |
| Stolen refresh token used after the owner | Family revoked on reuse, both parties signed out | Owner signs in again |
| Stolen access token | Valid until expiry | 15-minute lifetime ([ADR 0004](../../../adr/0004-es256-jwt-with-jwks.md)) |
| No `AUTH_JWT_PRIVATE_KEY` | Production: auth does not start. Development: an ephemeral key, tokens invalid after a restart | Explicit failure where it matters |
| JWKS unreachable from a service | That service answers `401` until it can fetch the keys. Fetched keys are kept by jose's `createRemoteJWKSet` cache (about 10 minutes, at most one refetch per 30 s), not by the `max-age` header | Recovers when auth is reachable |
| Expired sessions | Deleted by the TTL index on `expiresAt` | No clean-up job needed |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | partly: `apps/auth/tests/app/post-auth-login.spec.ts`, `apps/auth/src/features/auth/auth.service.spec.ts` (case-insensitive); the access and refresh tokens are not asserted |
| AC2 | `apps/auth/tests/app/post-auth-login.spec.ts` (`401 INVALID_CREDENTIALS`) |
| AC3 | `apps/auth/tests/app/post-auth-login.spec.ts` (`429`, `Retry-After`; 3 attempts in tests), `apps/auth/src/features/auth/auth.service.spec.ts` (right password while locked) |
| AC4 | partly: `apps/auth/tests/app/post-auth-refresh.spec.ts` checks the refresh token changes; the new access token is not asserted |
| AC5 | `apps/auth/tests/app/post-auth-refresh.spec.ts`, `apps/auth/src/features/auth/auth.service.spec.ts` |
| AC6 | not covered |
| AC7 | `apps/auth/tests/app/post-auth-logout.spec.ts` |
| AC8 | partly: `apps/auth/tests/app/get-auth-me.spec.ts` checks email, username, status and no hash; `id` and `roles` are not asserted |
| AC9 | `apps/auth/tests/app/get-auth-me.spec.ts` |
| AC10 | `apps/auth/tests/app/get-well-known-jwks.spec.ts` |
| AC11 | partly: `apps/web/src/features/auth/login-form.test.tsx` checks the identifier message and that nothing is sent; the password field's message is not asserted |
| AC12 | `apps/web/src/features/auth/login-form.test.tsx` |
| AC13 | `apps/web/src/lib/api.test.ts` |
| AC14 | `apps/web/src/lib/api.test.ts` |
| AC15 | not covered |

End to end (login, `/auth/me`, refresh, reuse, JWKS, login through the web origin): `tools/e2e/smoke.sh`.
`apps/auth/tests/app/postgres/post-auth-login.spec.ts` covers PostgreSQL but is skipped (`describe.skip`) while
MongoDB is active.

## Tasks

- [x] Login with email or username, throttling, dummy hashing, rehash on login
- [x] Refresh rotation with family revocation, logout, `/auth/me`
- [x] ES256 signing, JWKS endpoint, `@exodus/auth-guard` in every service
- [x] Web sign-in page, token storage, single-flight refresh, sign out
- [x] Fix the error body described in `docs/api/auth.md` (domain errors are `{ error: { code, message } }`)
- [ ] Add test for AC1: sign-in with the email and the username, in upper case, returns an access token and a
  refresh token
- [ ] Add test for AC4: the refresh returns a new access token
- [ ] Add test for AC6: two concurrent refreshes with the same token
- [ ] Add test for AC8: `/auth/me` returns `id` and `roles`
- [ ] Add test for AC11: the empty form shows the password field's message too
- [ ] Add test for AC15: the web sign-out

## Risks and follow-ups

- The failure counter is per identifier string: the email and the username of one account are counted
  separately (up to 10 guesses per 15 minutes), and there is no per-IP limit. Fix: count failures per account
  and add a per-IP limit.
- Concurrent refresh: if the winner stores its new session after the loser revoked the family, that new session
  stays valid. The web app avoids this by refreshing one at a time. Fix: check the family is not revoked after
  inserting the new session, or revoke sessions created later.
- Tokens in `sessionStorage` are readable by any XSS ([backlog](../../backlog.md)).
- UI gap: when renewal fails the web app does not open `/login`; the page shows the error and the header
  keeps its signed-in links until the next navigation.
- UI gap: a signed-in user can still open `/login` and `/register` (no redirect).
