# 004 — Backoffice account management: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

```mermaid
flowchart LR
    B["Backoffice pages<br/>/backoffice/accounts"] -->|"/api/account/*"| N["web origin<br/>(nginx / Vite)"]
    N --> C["account app<br/>admin routes, audit dispatch"]
    BS["Admin bootstrap<br/>(account app startup)"] --> SVC
    C --> SVC["AccountService"]
    SVC --> ES[("event store")]
    SVC --> RM[("accounts read model")]
    ES -->|domain events| K{{"Kafka"}}
    K --> AP["auth projection<br/>(sign-in)"]
    K --> PR["account projection"] --> RM
    C -->|"AuditLogged"| K
    K --> R["report async-event<br/>(005)"]
```

## Flows

**Predefined admin at startup** (AC1–AC3)

```mermaid
sequenceDiagram
    participant A as account app
    participant S as AccountService
    participant ES as event store
    A->>A: read BOOTSTRAP_ADMIN_EMAIL, _USERNAME, _PASSWORD
    alt any of the three missing
        A->>A: skip
    else all set
        A->>S: registerMember(roles: [ADMIN])
        alt email and username free
            S->>ES: MemberAccountCreated
            A->>A: log "backoffice admin created"
        else taken
            S-->>A: IdentityTakenError
            A->>A: log "not created: already taken", start normally
        end
    end
```

**List and "Load more"** (AC4–AC6)

```mermaid
sequenceDiagram
    participant W as Accounts page
    participant C as account app
    W->>C: GET /accounts?first=20&status=SUSPENDED
    C-->>W: 200 {edges, pageInfo: {hasNextPage: true, endCursor}}
    W->>C: GET /accounts?first=20&status=SUSPENDED&after={endCursor}
    C-->>W: 200 {edges, pageInfo: {hasNextPage: false}}
```

**An edit and its audit** (delete has the same shape; AC7–AC13)

```mermaid
sequenceDiagram
    participant W as Accounts page
    participant C as account app
    participant ES as event store
    participant K as Kafka
    W->>C: PATCH /accounts/:id {firstName, lastName}
    C->>ES: MemberAccountProfileUpdated
    C-)K: AuditLogged {actor: admin, action: account.updated, target, changes}
    C-->>W: 200 Account
    W->>W: replace the row from the response
    Note over C: deleting a deleted account: no event, no AuditLogged, 200
```

## Contracts

All routes need an admin access token. Examples only: errors, parameter ranges and error bodies are in
[api/account.md](../../../api/account.md). `POST /accounts` is in
[001](../001-member-registration/design.md#contracts), `PATCH /accounts/:id/status` in
[003](../003-account-profile-and-status/design.md#contracts).

**`GET /accounts`** (query: `first`, `after`, `status`, `email`)

```http
GET /accounts?first=20&status=ACTIVE&email=ada
```

```json
200 OK
{ "edges": [{ "node": { "id": "Ci4dQoMYFufAAL6YVMctP", "email": "ada@example.com", "status": "ACTIVE", "…": "…" },
              "cursor": "AZQv3m9cT1eI2kq0x7bQ4A" }],
  "pageInfo": { "hasNextPage": false, "endCursor": "AZQv3m9cT1eI2kq0x7bQ4A" } }
```

**`GET /accounts/:id`**

```http
GET /accounts/Ci4dQoMYFufAAL6YVMctP
```

```json
200 OK
{ "id": "Ci4dQoMYFufAAL6YVMctP", "email": "ada@example.com", "username": "ada", "status": "ACTIVE", "…": "…" }
```

Reads the read model, or the aggregate if the account is not projected yet.

**`PATCH /accounts/:id`** (only `firstName`, `lastName`, `phoneNumber`)

```http
PATCH /accounts/Ci4dQoMYFufAAL6YVMctP
Content-Type: application/json

{ "phoneNumber": "+639171234567" }
```

```json
200 OK
{ "id": "Ci4dQoMYFufAAL6YVMctP", "firstName": "Ada", "lastName": "Lovelace", "phoneNumber": "+639171234567", "…": "…" }
```

**`DELETE /accounts/:id`**

```http
DELETE /accounts/Ci4dQoMYFufAAL6YVMctP
```

```json
200 OK
{ "id": "Ci4dQoMYFufAAL6YVMctP", "status": "DELETED", "…": "…" }
```

Deleting a deleted account also returns `200` (no event, no audit).

**Predefined admin settings** (account service; password from a secret)

```dotenv
BOOTSTRAP_ADMIN_EMAIL=admin@exodus.local
BOOTSTRAP_ADMIN_USERNAME=admin
BOOTSTRAP_ADMIN_PASSWORD=<secret>
```

All three set: create once; any missing: skip. These values skip the registration input rules, so keep them
within those rules yourself ([api/account.md](../../../api/account.md)).

**`AuditLogged`** contract: [005 design](../005-reports-and-audit-log/design.md#contracts). `changes` per action:
`account.updated` the fields sent, `account.deleted` `{}`.

## Data model

None of its own: the account read model and event stream belong to
[001](../001-member-registration/design.md#data-model) and [003](../003-account-profile-and-status/design.md#data-model).
