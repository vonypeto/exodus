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
| Web | `apps/web/src/routes/login.tsx`, `__root.tsx` (sign out), `index.tsx` (landing by role), `apps/web/src/features/auth/login-form.tsx`, `auth-api.ts`, `require-guest.ts` (signed-in users leave `/login`), `apps/web/src/lib/session.ts`, `api.ts` (refresh, session end), `apps/web/src/router.tsx` (opens `/login?ended=…`) | — |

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
| Expired sessions | MongoDB deletes them with the TTL index on `expiresAt`; PostgreSQL keeps them | No clean-up job on MongoDB; PostgreSQL needs one (see risks) |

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
| AC11 | partly: `apps/web/tests/forms.test.tsx` ("shows field errors and does not submit when empty") checks the identifier message and that nothing is sent; the password field's message is not asserted |
| AC12 | `apps/web/tests/forms.test.tsx` ("submits the values and shows the server error in plain words") |
| AC13 | `apps/web/tests/lib.test.ts` ("on 401 refreshes once, even for parallel requests…") |
| AC14 | `apps/web/tests/lib.test.ts` ("a failed refresh signs out…", "…account is disabled ends the session…"), `apps/web/tests/routes.test.tsx` ("a failed token refresh clears the session and opens /login with a message", "…account was disabled opens /login saying so") |
| AC15 | partly: `apps/web/tests/routes.test.tsx` ("sign out with an expired token goes straight to /login…") checks the tokens are forgotten and the sign-in page opens; the logout request is not asserted |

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
- [ ] Add test for AC15: the web sign-out sends the logout request

## Risks and follow-ups

- The failure counter is per identifier string: the email and the username of one account are counted
  separately (up to 10 guesses per 15 minutes), and there is no per-IP limit. Fix: count failures per account
  and add a per-IP limit.
- Concurrent refresh: if the winner stores its new session after the loser revoked the family, that new session
  stays valid. The web app avoids this by refreshing one at a time. Fix: check the family is not revoked after
  inserting the new session, or revoke sessions created later.
- Tokens in `sessionStorage` are readable by any XSS ([backlog](../../backlog.md)).
- Anyone can lock a member out: 5 wrong passwords for their email or username block every sign-in for it
  for 15 minutes. The counter's `incr` and `expire` are two calls (`login-throttler.ts`), so a crash between
  them leaves a key with no expiry, locked for good. Fix: a per-IP limit next to the per-identifier one, and
  one atomic `SET … EX NX` + `INCR` (or a Lua script).
- The JWKS publishes one key, so a key rotation cannot serve the old and the new key side by side; tokens
  signed with the old key fail at once. The ephemeral development key reuses the key id `auth-1`, so a
  service that cached the previous key gets a mismatch after an auth restart. Fix: publish a list of keys
  (current and previous) and give an ephemeral key a random id.
- PostgreSQL sessions are never purged (MongoDB has a TTL index; PostgreSQL has no clean-up), and no session
  has an absolute lifetime: rotating the refresh token keeps a session alive for ever. Fix: a clean-up job
  for PostgreSQL and a maximum session age from the first sign-in.
- Express `trust proxy` is not set, so the IP stored with a session is the proxy's (nginx, load balancer),
  not the member's. Fix: set `trust proxy` to the number of proxies in front.
- The auth projection pod (`--mode projection`) loads the JWT signing key although it signs nothing. Fix:
  give the key only to the `app` mode.
