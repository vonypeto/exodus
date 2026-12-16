# 0009 — Aggregates create, projections share state, async events for side effects

- **Status:** Accepted
- **Date:** 2026-12-16
- **Supersedes:** the earlier version of this ADR ("Services communicate through async events"), which had auth
  register members and publish `MemberRegistered`; and the registration flow in [0003](0003-auth-owns-credentials.md)

## Context

The earlier version made async events the only way services talk: auth created the credential and dispatched
`MemberRegistered`, account created the account from it, and account dispatched `AccountStatusChanged` back to
auth. That spread one use case over two services and needed compensation (`cancelRegistration`,
`503 REGISTRATION_UNAVAILABLE`), re-send tricks and a dual write with a known orphan case. The owner chose the
model of the reference codebase: state changes go through an event-sourced aggregate, and other
services build what they need from its domain events.

## Decision

Where each mechanism is used:

| Need | Mechanism | Example |
|---|---|---|
| Create or change state | Command on an aggregate (single entry point) | `AccountService.registerMember` for `POST /accounts/register` and `POST /accounts` |
| State another service must own | Projection of the owner's domain events | Auth's account projection builds credentials from `MemberAccountCreated` / `MemberAccountStatusChanged` |
| Side effects after the fact | Async event (`@exodus/async-event-module`) | `AccountCreated` → welcome email, CRM, analytics |

- Registration lives on the account service. `registerMember` ~~checks email/username against the read
  model~~ (see Update), hashes the password (scrypt, `@exodus/password-hasher`) and runs `CreateMemberAccount`. `MemberAccountCreated`
  carries `passwordHash`, never plaintext (trade-off in [0003](0003-auth-owns-credentials.md)).
- Auth runs `--mode projection --projections account` (projection id `auth.projection.account`); the account
  service's projection broker routes account events to it. `MemberAccountCreated` → `createCredential`
  (idempotent on id); `MemberAccountStatusChanged` → disable (blocked statuses, sessions revoked) or enable.
- Async events name their targets at the dispatch: `dispatch([AsyncEventContexts.Account], …)`. Each context is
  one topic (`async-event-<context>`), so `[Account, Wallet]` sends one message per service. A failed dispatch
  after the state change is logged, not returned as an error. No target tables.
- Services still never call each other over HTTP.
- Removed: `POST /auth/register`, `cancelRegistration`, `RegistrationUnavailableError`, `MemberRegistered`,
  `AccountStatusChanged`, the `*AsyncEventTargets` tables, `AsyncEventContexts.Auth` and auth's `asyncevent` mode.
- ~~No DataLoader~~ (see Update).

## Alternatives considered

| Option | Why not |
|---|---|
| Keep the earlier version (auth registers, `MemberRegistered`) | Two-service use case, compensation and orphan cases; operator-created members need a second path |
| Auth reads the account read model or calls account over HTTP | Cross-service data or availability coupling |
| Async events instead of a projection for credentials | Async events are not replayable from the event store; a projection rebuilds from history |
| Reserve email/username before the command now | ~~More moving parts than needed yet~~: now built (see Update) |

## Consequences

- Positive: one entry point for self-registration and operator creation; auth state is rebuildable from the
  event store; no compensation path; async events are optional side effects that never fail a request.
- Negative: eventual consistency in the other direction: `POST /auth/login` can return `401` for a moment after
  registering, until auth's projection (and account's broker) has processed the event.
- ~~Negative: uniqueness is checked against the read model, so two concurrent registrations can both pass~~
  (see Update).
- Unchanged delivery guarantees of `@exodus/async-event-module` (tests in
  `packages/async-event-module/src/delivery.spec.ts`): `dispatch()` rejects when Kafka rejects; a throwing handler
  is retried (offset not committed); deduplication marks an event handled only after success; a handler that
  keeps throwing stops its consumer, so handlers log and return for errors that can never succeed.

- Known gap: the broker routes events to a projection only once it has registered its stream, so accounts
  created before auth's projection first starts in a new environment do not reach it (no backfill yet).
  Start `auth-projection` before opening registration.

## Update

Two points above no longer match the code; the rest of the decision stands.

- **Uniqueness uses reservations, not the read model.** `AccountService.reserve` inserts `email:…` and
  `username:…` keys into a `reservations` collection with a unique index (migration
  `1797406178-create-reservations`) before the command, so two concurrent registrations of the same email cannot
  both pass. A failed save releases the keys; what happens to them after a delete:
  [001 spec](../planning/features/001-member-registration/spec.md) FR-4.
- **A DataLoader exists.** `apps/account/src/apps/app/dataloader.service.ts` batches the account lookups of one
  request into one `AccountService.findByIds` query; `GET /accounts/me` and `GET /accounts/:id` use it, and it
  falls back to the aggregate for an id not projected yet.
