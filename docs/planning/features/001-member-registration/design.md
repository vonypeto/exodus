# 001 — Member registration: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

```mermaid
flowchart LR
    V["Visitor (web /register)<br/>or admin"] -->|"POST /accounts/register<br/>POST /accounts"| ACC["account app"]
    ACC --> RES[("reservations")]
    ACC -->|MemberAccountCreated| ES[("event store")]
    ES -->|"Kafka stream, routed by<br/>account's broker"| AP["account projection"] --> ACCDB[("accounts")]
    ES -->|"Kafka stream, routed by<br/>account's broker"| AUP["auth projection"] --> CRED[("credentials")]
    ACC -->|AccountCreated| KA[["async-event-account"]] --> WEL["account asyncevent<br/>welcome flow"]
    ACC -->|"AuditLogged"| KR[["async-event-report"]] --> AUD["report asyncevent<br/>audit log (005)"]
    V -->|"POST /auth/login"| AUTH["auth app"] --> CRED
```

The whole event path (store, `exodus.main`, broker): [architecture/messaging.md](../../../architecture/messaging.md).

## Flows

### Self-registration from the web app

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitor (web /register)
    participant ACC as account app
    participant RES as reservations
    participant ES as event store + stream
    participant K as Kafka
    participant AUP as auth projection
    participant AUTH as auth app
    V->>ACC: POST /accounts/register {email, username, password}
    ACC->>RES: insert keys email:{email} and username:{username} (unique index)
    alt a key is taken
        ACC-->>V: 409 IDENTITY_TAKEN
    else both claimed
        ACC->>ES: CreateMemberAccount → MemberAccountCreated {email, username, roles, passwordHash}
        ACC-)K: AccountCreated → async-event-account
        ACC-)K: AuditLogged account.created → async-event-report
        ACC-->>V: 201 Account
        ES-)AUP: MemberAccountCreated
        AUP->>AUP: create credential ACTIVE (idempotent on id)
        loop up to 10 times, every 500 ms
            V->>AUTH: POST /auth/login {identifier: username, password}
            AUTH-->>V: 401 INVALID_CREDENTIALS until the credential exists, then 200 TokenPair
        end
        V->>V: open /account
    end
```

`POST /accounts` (admin token, optional `roles`) runs the same steps without the sign-in loop; the audit entry's
actor is the admin instead of `null`.

## Contracts

Examples only. Errors, field rules and error bodies: [api/account.md](../../../api/account.md).

**`POST /accounts/register`** (public)

```http
POST /accounts/register
Content-Type: application/json

{ "email": "Ada@Example.com", "username": "Ada", "password": "correct horse battery" }
```

```json
201 Created
{ "id": "…", "email": "ada@example.com", "username": "ada", "roles": ["MEMBER"], "type": "MEMBER",
  "status": "ACTIVE", "createdAt": "2026-12-16T02:40:00.000Z", "updatedAt": "2026-12-16T02:40:00.000Z" }
```

**`POST /accounts`** (admin)

```http
POST /accounts
Authorization: Bearer <admin access token>
Content-Type: application/json

{ "email": "grace@example.com", "username": "grace", "password": "another long password", "roles": ["MEMBER", "ADMIN"] }
```

`201 Created` with the Account, `roles` as sent.

**`MemberAccountCreated`** (domain event, aggregate id = account id, version 1)

```json
{ "email": "ada@example.com", "username": "ada", "roles": ["MEMBER"], "passwordHash": "scrypt$…" }
```

**`AccountCreated`** (async event, topic `async-event-account`)

```json
{ "id": "…", "type": "AccountCreated", "payload": { "account": "…", "email": "ada@example.com", "username": "ada" },
  "timestamp": "…" }
```

**`AuditLogged`** contract: [005 design](../005-reports-and-audit-log/design.md#contracts). For
`account.created`, `actor` is `null` (self-registration) or the admin, and `changes` is
`{ email, username, roles }`.

## Data model

```mermaid
erDiagram
    ACCOUNT ||--|{ RESERVATION : "claims 2 keys"
    ACCOUNT ||--|| CREDENTIAL : "same id, auth DB"
    RESERVATION {
        id id PK
        string key UK "email:address or username:name"
        id account FK
        date createdAt
    }
    ACCOUNT {
        id id PK
        string email UK "lower case"
        string username UK "lower case"
        string type "MEMBER"
        string roles "list of MEMBER, ADMIN"
        string status "ACTIVE on creation"
        date createdAt
        date updatedAt
    }
    CREDENTIAL {
        id id PK "= account id"
        string email UK
        string username UK
        string passwordHash "scrypt, upgraded on sign-in"
        string status "ACTIVE or DISABLED"
        string roles
        date createdAt
        date updatedAt
    }
```

- `reservations` (account DB): unique index on `key`. Kept for saved accounts ([spec](spec.md) FR-4).
- `accounts` (account read model; the aggregate state has the same fields): unique `email`, unique `username`,
  `(status, _id desc)` for the admin list. Profile fields are added by
  [003](../003-account-profile-and-status/design.md).
- `credentials` (auth DB): unique `email`, unique `username`. Sessions: [002](../002-sign-in-and-sessions/design.md).
