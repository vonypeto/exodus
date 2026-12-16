# 0003 — Auth owns credentials and sessions; account owns profile and lifecycle

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The original code stored plain-text passwords in the account aggregate's events and read model. Event streams
are immutable and fan out to every consumer, so secrets there can never be removed.

## Decision

- `apps/auth` owns credentials (scrypt hash) and sessions in its own database, and is the only service that
  verifies passwords and issues tokens.
- `apps/account` owns identity, profile and status. Members are created there (`registerMember`); see
  [ADR 0009](0009-services-communicate-through-async-events.md).
- Credentials are a projection of account events (auth's `auth.projection.account`): `MemberAccountCreated`
  creates the credential, `MemberAccountStatusChanged` disables it (revoking sessions) or re-enables it.
- `MemberAccountCreated` carries `passwordHash` (scrypt, hashed by the account service with
  `@exodus/password-hasher`). A plaintext password or token never goes in an event. The account aggregate state
  and read model never store the hash.

## Alternatives considered

| Option | Why not |
|---|---|
| Plaintext password in the event, hashed by auth | Plaintext in an immutable store |
| Auth registers members and publishes `MemberRegistered` (earlier ADR 0009) | Two-service use case with compensation; see 0009 |
| Auth reads account's read model or calls account | Cross-service data or availability coupling |

## Consequences

- Positive: sign-in data and sessions stay in one service; credentials can be rebuilt from the event store.
- Negative: the hash is in the immutable event store and on the event stream, so it cannot be deleted and is
  exposed to anyone who can read either. Mitigations: hash only (scrypt, per-password salt); Kafka is internal;
  consumers other than auth ignore the field.
- Negative: a new member can sign in only after auth's projection has run (`401` for a moment after registering).
