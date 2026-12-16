# EPIC-001 — Identity and accounts

- **Status:** done
- **Owner:** platform · **Updated:** 2026-12-16
- **Goal:** members register, sign in and manage their profile; admins suspend or reactivate accounts,
  and a suspension takes effect in every service.
- **Out of scope:** email verification, password reset, MFA, social login (future epics).

## Stories

### 001.1 — Register

- **Status:** done
- **As a** visitor **I want** to register with email, username and password **so that** I get an account and
  can sign in. **As an** admin **I want** to create a member (optionally with roles) the same way.

**Acceptance criteria**

1. **Given** a valid, unused email and username **When** I `POST /accounts/register` **Then** I get `201` with the
   account (no password or hash in the response), `MemberAccountCreated` (with the scrypt `passwordHash`) is
   stored, and `AccountCreated` is dispatched to the account context.
2. **Given** an email or username already registered (any case) **When** I register **Then** I get `409 IDENTITY_TAKEN`.
3. **Given** invalid input **When** I register **Then** I get `400` naming the invalid fields.
4. **Given** `AccountCreated` cannot be dispatched **When** I register **Then** I still get `201` (the failure is logged).
5. **Given** an admin token **When** they `POST /accounts` with `roles` **Then** the member is created with those
   roles; a member gets `403`, an anonymous caller `401`.
6. **Given** auth's account projection has handled `MemberAccountCreated` **When** I `POST /auth/login` **Then** I get
   a token pair; a replay of the event changes nothing.

**Tests:** `apps/account/tests/app/post-accounts-register.spec.ts`, `post-accounts.spec.ts`,
`apps/account/src/features/account/aggregates/account.aggregate.spec.ts`,
`apps/auth/tests/account-projection/account-projection.spec.ts`, `apps/auth/src/features/auth/auth.service.spec.ts`

### 001.2 — Sign in, refresh, sign out

- **Status:** done

**Acceptance criteria**

1. **Given** a registered member **When** I `POST /auth/login` with email or username **Then** I get a token pair.
2. **Given** a wrong password **When** I sign in **Then** `401 INVALID_CREDENTIALS`; after 5 failures in 15 min
   (3 in tests) **Then** `429 TOO_MANY_ATTEMPTS` with `Retry-After`.
3. **Given** a refresh token **When** I `POST /auth/refresh` **Then** I get a new pair and the old token stops working;
   **When** the old token is reused **Then** the whole token family is revoked (theft detection).
4. **Given** a signed-in session **When** I `POST /auth/logout` **Then** its refresh token stops working.

**Tests:** `apps/auth/tests/app/post-auth-login.spec.ts`, `post-auth-refresh.spec.ts`, `post-auth-logout.spec.ts`

### 001.3 — Account API

- **Status:** done

**Acceptance criteria**

1. **Given** a member token **When** I `GET /accounts/me` right after creation **Then** I see my account, even
   before the projection has caught up (falls back to the aggregate).
2. **Given** `AccountCreated` **When** the account async-event consumer handles it **Then** the welcome flow runs
   once (deduplicated by event id); a handler failure is retried, not dropped.
3. **Given** an admin token **When** I `GET /accounts?first=&after=&status=` **Then** I get a cursor page, newest
   first; a malformed cursor is `400`; a member is `403`.

**Tests:** `apps/account/tests/app/*.spec.ts`, `apps/account/tests/async-event/account-created.spec.ts`,
`packages/async-event-module/src/delivery.spec.ts` (retry on handler failure)

### 001.4 — Suspension takes effect everywhere

- **Status:** done

**Acceptance criteria**

1. **Given** an admin **When** they `PATCH /accounts/:id/status` to `SUSPENDED` **Then** `MemberAccountStatusChanged`
   is stored; setting the current status again succeeds without a new event; a member gets `403`.
2. **Given** `MemberAccountStatusChanged(SUSPENDED)` **When** auth's account projection handles it **Then** the
   credential is disabled and every session is revoked; replaying the event changes nothing more; `ACTIVE`
   re-enables sign-in.

**Tests:** `apps/account/tests/app/patch-accounts-status.spec.ts`, `apps/auth/tests/account-projection/account-projection.spec.ts`

## Technical analysis

- **Where:** `apps/account` (registration, event-sourced Account aggregate, projection + broker, query service),
  `apps/auth` (credentials from its account projection, sessions, tokens, JWKS), `@exodus/password-hasher`,
  `@exodus/auth-guard` (JWT verification in every service).
- **Data:** auth DB `credentials`, `sessions` (TTL on `expiresAt`); account event store + `accounts` read model.
- **Events:** domain `MemberAccountCreated` (with `passwordHash`) `| ProfileUpdated | StatusChanged`, projected by
  account (read model) and auth (credentials); async `AccountCreated` (side effects only).
- **Failure modes:** auth projection down or lagging → login `401` until it catches up; `AccountCreated` dispatch
  fails → logged, request still `201`; concurrent registrations of one email can both pass the read-model check
  (upgrade: reservation pattern, ADR 0009); Kafka delivers at least once → projections and consumers are idempotent.

### Registration

```mermaid
sequenceDiagram
    participant C as Client
    participant ACC as account app
    participant ES as Event store + stream
    participant AU as auth projection
    participant DB as Auth DB
    participant K as Kafka async-event-account
    C->>ACC: POST /accounts/register (or admin POST /accounts)
    ACC->>ACC: read-model uniqueness check, scrypt hash
    ACC->>ES: MemberAccountCreated (aggregate v1, passwordHash)
    ACC-)K: AccountCreated (welcome flow)
    ACC-->>C: 201 account
    ES-)AU: MemberAccountCreated (routed by account's broker)
    AU->>DB: create credential (ACTIVE, idempotent on id)
```

From here `POST /auth/login` succeeds; before it, `401`.

### Suspension

```mermaid
sequenceDiagram
    participant Admin
    participant ACC as account
    participant ES as Event store + stream
    participant AU as auth projection
    participant DB as Auth DB
    Admin->>ACC: PATCH /accounts/:id/status SUSPENDED
    ACC->>ES: MemberAccountStatusChanged
    ACC-->>Admin: 200 account
    ES-)AU: MemberAccountStatusChanged
    AU->>DB: credential DISABLED
    AU->>DB: revoke all sessions (revokedAt = now)
```

## Risks and open questions

- Dual write (event store, then Kafka) can delay events to projections on crash; an outbox is a future
  improvement (see ADR 0002).
- The password hash lives in the immutable event store (ADR 0003).
