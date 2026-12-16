# 0009 — Services communicate through async events, not synchronous HTTP

- **Status:** Accepted
- **Date:** 2026-12-16
- **Supersedes:** the registration flow in [0003](0003-auth-owns-credentials.md)

## Context

Registration used to call the account service synchronously (`POST /internal/accounts` with a shared API key,
timeout and retry). That made auth's availability depend on account's: when account was slow or down, every
registration waited through all retries and then failed. A synchronous call also needed a shared secret, an
internal-only route, and (to be safe under load) a circuit breaker.

## Decision

- Services never call each other over HTTP. They publish integration events on `async-event-<context>`
  topics (`@exodus/async-event-module`) and react to the events they subscribe to.
- Registration: auth creates the credential (`ACTIVE`) and the first session, then its controller dispatches
  `MemberRegistered { account, email, username }` to the account context. If the dispatch fails, the
  controller calls `AuthService.cancelRegistration` (delete credential, revoke session) and returns
  `503 REGISTRATION_UNAVAILABLE`, so the user can retry with the same identity.
- The account async-event consumer creates the member account, idempotent on the account id, and dispatches
  `AccountCreated` only when it actually created one. An id reused by another identity is logged and skipped
  (a retry cannot fix it).
- `POST /internal/accounts`, `InternalApiKeyGuard`, `INTERNAL_API_KEY` and `ACCOUNT_SERVICE_URL` are removed.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep HTTP and add a circuit breaker | Still couples availability; needs a shared secret and an internal route |
| Account owns registration and calls auth | Same coupling in the other direction; account would see passwords |
| Credential `PENDING` until `AccountCreated` arrives | Blocks sign-in on consumer lag for no security gain; adds a consumer to auth |

## Consequences

- Positive: auth registers users while account is down (the event waits in Kafka); no shared secret; fewer
  moving parts; one integration style across services.
- Negative: the account appears asynchronously, so `GET /accounts/me` can return `404` for a moment after
  registering. `GET /auth/me` is available immediately.
- Delivery guarantees this relies on (`@exodus/async-event-module`, fixed with this decision; tests in
  `packages/async-event-module/src/delivery.spec.ts`):
  - `dispatch()` rejects when Kafka rejects, so callers can compensate (it used to log and resolve).
  - A consumer handler that throws is retried: the offset is not committed and the deduplication key is
    released (it used to log and commit, which lost the event). A handler that wants to skip a message
    catches the error and returns, as the `MemberRegistered` handler does for a reused id.
- Known gaps (dual write, until a transactional outbox exists; see ADR 0002 follow-ups):
  - If Kafka stores the event but the publish call still fails (timeout), auth rolls back while the account
    is created later. Re-registering gets a new id; the projection then rejects the second account's read-model
    row on the unique email index, so the first account is left as an orphan to clean up.
  - `PATCH /accounts/:id/status` changes the aggregate before dispatching `AccountStatusChanged`; if the
    dispatch fails the admin gets a `500` and auth is not told. Setting the same status again does not
    re-dispatch, so the runbook step is to set another status and back.
