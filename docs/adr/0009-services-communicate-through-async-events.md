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
  - A consumer handler that throws is retried: the offset is not committed (it used to log and commit,
    which lost the event). Deduplication runs in every environment (it used to run only outside
    development, staging and production) and marks an event handled only after its handler succeeds, so a
    crash mid-handler never blocks the retry.
  - A handler that keeps throwing stops its consumer: KafkaJS retries about 30 s, then restarts the consumer
    from the same offset, again and again (each restart rebalances the group). So a handler catches errors
    that can never succeed, logs them and returns, as the `MemberRegistered` handler does for a reused id.
- Re-sending instead of losing:
  - `PATCH /accounts/:id/status` dispatches `AccountStatusChanged` even when the status did not change, so
    repeating the request re-sends an event whose dispatch failed (auth's handling is idempotent).
  - The `MemberRegistered` handler dispatches `AccountCreated` on every delivery, with the account id as the
    event id, so a failed dispatch is retried with the event and the welcome flow still runs once per account.
- Known gap (dual write, until a transactional outbox exists; see ADR 0002 follow-ups): if Kafka stores
  `MemberRegistered` but the publish call still fails (timeout), auth rolls back while the account is created
  later. Re-registering gets a new id; the projection skips the second account's read-model row on the unique
  email index, so the admin list shows the orphan instead. `GET /accounts/me` still works (it falls back to the
  aggregate). Clean up the orphan by its id.
