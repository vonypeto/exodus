# EPIC-001 — Identity and accounts

- **Status:** done
- **Owner:** platform · **Updated:** 2026-12-16
- **Goal:** members register, sign in and manage their profile; admins suspend or reactivate accounts,
  and a suspension takes effect in every service.
- **Out of scope:** email verification, password reset, MFA, social login (future epics).

## Stories

### 001.1 — Register

- **Status:** done
- **As a** visitor **I want** to register with email, username and password **so that** I get an account and tokens.

**Acceptance criteria**

1. **Given** a valid, unused email and username **When** I `POST /auth/register` **Then** I get `201` with an
   access token (ES256, 15 min) and a refresh token, and `MemberRegistered` is published for the account service.
2. **Given** a username or email already registered **When** I register **Then** I get `409 IDENTITY_TAKEN`.
3. **Given** invalid input **When** I register **Then** I get `400` naming the invalid fields.
4. **Given** the account service is down **When** I register **Then** registration still succeeds; the account
   is created when the account consumer catches up.
5. **Given** `MemberRegistered` cannot be published **When** I register **Then** I get `503 REGISTRATION_UNAVAILABLE`,
   nothing is left behind, and registering again with the same identity works.

**Tests:** `apps/auth/tests/app/post-auth-register.spec.ts`, `apps/auth/src/features/auth/auth.service.spec.ts`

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

1. **Given** `MemberRegistered` **When** the account consumer handles it **Then** the account is created once and
   `AccountCreated` (event id = account id) is dispatched; a redelivery creates nothing and re-sends the same
   `AccountCreated`, so a failed dispatch is not lost and the welcome flow runs once; another identity on the
   same id is logged and skipped.
2. **Given** a member token **When** I `GET /accounts/me` once the account consumer has handled
   `MemberRegistered` **Then** I see my account, even before the projection has caught up (before the consumer
   runs it is `404`).
3. **Given** the account consumer's handler fails (e.g. a database error) **When** Kafka redelivers
   `MemberRegistered` **Then** the account is created on the retry; the failure does not drop the event.
4. **Given** an admin token **When** I `GET /accounts?first=&after=&status=` **Then** I get a cursor page, newest
   first; a malformed cursor is `400`; a member is `403`.

**Tests:** `apps/account/tests/app/*.spec.ts`, `apps/account/tests/async-event/member-registered.spec.ts`,
`packages/async-event-module/src/delivery.spec.ts` (retry on handler failure)

### 001.4 — Suspension takes effect everywhere

- **Status:** done

**Acceptance criteria**

1. **Given** an admin **When** they `PATCH /accounts/:id/status` to `SUSPENDED` **Then** `AccountStatusChanged`
   is dispatched; setting the same status again re-sends it (heals a failed dispatch; auth's handling is
   idempotent); a member gets `403`.
2. **Given** `AccountStatusChanged(SUSPENDED)` **When** auth consumes it **Then** the credential is disabled and every
   session is revoked; replaying the event changes nothing more; `ACTIVE` re-enables sign-in.

**Tests:** `apps/account/tests/app/patch-accounts-status.spec.ts`, `apps/auth/tests/async-event/account-status-changed.spec.ts`

## Technical analysis

- **Where:** `apps/auth` (credentials, sessions, tokens, JWKS), `apps/account` (event-sourced Account aggregate,
  projection, query service), `@exodus/auth-guard` (JWT verification in every service).
- **Data:** auth DB `credentials`, `sessions` (TTL on `expiresAt`); account event store + `accounts` read model.
- **Events:** domain `MemberAccountCreated | ProfileUpdated | StatusChanged`; async `MemberRegistered`, `AccountCreated`, `AccountStatusChanged`.
- **Failure modes:** account service down during register → `MemberRegistered` waits in Kafka and the account
  is created later; publish fails → credential removed, `503`; Kafka delivers at least once → consumers and
  projections are idempotent (ADR 0009).

### Registration

```mermaid
sequenceDiagram
    participant C as Client
    participant A as auth
    participant DB as Auth DB
    participant K as Kafka
    participant ACC as account async
    participant ES as Event store
    C->>A: POST /auth/register
    A->>DB: create credential (ACTIVE, scrypt hash) + session (refresh hash)
    A->>K: MemberRegistered (id, email, username)
    A-->>C: 201 { accessToken, refreshToken }
    K-)ACC: deliver (deduplicated)
    ACC->>ES: MemberAccountCreated (aggregate v1, idempotent on id)
    ACC-)K: AccountCreated (welcome flow)
```

### Suspension

```mermaid
sequenceDiagram
    participant Admin
    participant ACC as account
    participant ES as Event store
    participant K as Kafka
    participant AU as auth consumer
    participant DB as Auth DB
    Admin->>ACC: PATCH /accounts/:id/status SUSPENDED
    ACC->>ES: MemberAccountStatusChanged
    ACC->>K: AccountStatusChanged (async-event-auth)
    ACC-->>Admin: 200 account
    K->>AU: AccountStatusChanged
    AU->>DB: credential DISABLED
    AU->>DB: revoke all sessions (revokedAt = now)
```

## Risks and open questions

- Dual write (event store, then Kafka) can lose an async event on crash; an outbox is a future improvement
  (see ADR 0002).
