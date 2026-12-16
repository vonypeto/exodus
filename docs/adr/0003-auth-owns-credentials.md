# 0003 — Auth owns credentials and sessions; account owns profile and lifecycle

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The original code stored plain-text passwords in the account aggregate's events and read model. Event streams
are immutable and fan out to every consumer, so secrets there can never be removed.

## Decision

- `apps/auth` stores credentials (scrypt hash) and sessions in its own database.
- `apps/account` stores identity profile and status; its events carry no secrets.
- Registration is a saga in auth: credential `PENDING` → `POST /internal/accounts` (idempotent on id) →
  `ACTIVE`; on failure the credential is deleted (compensation) so the user can retry.
- Account status changes reach auth as the `AccountStatusChanged` integration event, which disables the
  credential and revokes sessions.

## Alternatives considered

| Option | Why not |
|---|---|
| Account service also stores the password hash | Couples identity lifecycle with secrets; every account consumer sees hash events |
| Auth reads account's event store | Cross-service data coupling |

## Consequences

- Positive: secrets confined to one service; clear ownership; each service can choose its database.
- Negative: registration spans two services (handled by idempotency + compensation).
