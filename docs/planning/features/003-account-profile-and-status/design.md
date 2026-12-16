# 003 — Account profile and status: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

```mermaid
flowchart LR
    M["Member<br/>web /account"] -->|"GET, PATCH /accounts/me"| ACC["account app"]
    AD["Admin<br/>backoffice accounts page"] -->|"PATCH /accounts/:id/status"| ACC
    ACC -->|"read, missing row → aggregate"| RM[("accounts")]
    ACC -->|"UpdateProfile, ChangeStatus"| ES[("event store")]
    ES -->|"Kafka stream, routed by<br/>account's broker"| AP["account projection"] --> RM
    ES -->|"Kafka stream, routed by<br/>account's broker"| AUP["auth projection"] --> ADB[("credentials, sessions")]
    ACC -->|AuditLogged| KR[["async-event-report"]] --> REP["report asyncevent<br/>audit log (005)"]
```

## Flows

### Read and edit your own profile

```mermaid
sequenceDiagram
    autonumber
    actor M as Member (web /account)
    participant ACC as account app
    participant RM as accounts read model
    participant AG as Account aggregate + event store
    participant K as Kafka async-event-report
    M->>ACC: GET /accounts/me (Bearer)
    ACC->>RM: find by id (DataLoader, one query per request)
    alt no row yet
        ACC->>AG: load from events
    end
    ACC-->>M: 200 Account (404 if no account at all)
    M->>ACC: PATCH /accounts/me {firstName, lastName}
    ACC->>AG: UpdateProfile → MemberAccountProfileUpdated {sent fields}
    ACC-)K: AuditLogged account.updated {sent fields}
    ACC-->>M: 200 Account (state from the aggregate)
    AG-)RM: account projection applies the change
```

### Suspend and reactivate

```mermaid
sequenceDiagram
    autonumber
    actor AD as Admin
    participant ACC as account app
    participant AG as Account aggregate + event store
    participant K as Kafka async-event-report
    participant AUP as auth projection
    participant DB as auth DB
    AD->>ACC: PATCH /accounts/:id/status {status: SUSPENDED, reason}
    alt status already SUSPENDED
        ACC-->>AD: 200 Account (no event, no audit)
    else changed
        ACC->>AG: ChangeStatus → MemberAccountStatusChanged {status, reason}
        ACC-)K: AuditLogged account.status-changed {status, reason}
        ACC-->>AD: 200 Account
        AG-)AUP: MemberAccountStatusChanged
        alt SUSPENDED, INACTIVE or DELETED
            AUP->>DB: credential DISABLED, revokedAt on every open session
        else ACTIVE
            AUP->>DB: credential ACTIVE
        else PENDING
            AUP->>AUP: nothing
        end
    end
```

After a block, `POST /auth/login` with the right password answers `403 ACCOUNT_DISABLED` and `POST /auth/refresh`
answers `401 INVALID_REFRESH_TOKEN` (the session is revoked). Reactivation does not restore sessions. The
backoffice accounts page sends `{status}` only and replaces the row with the `200` response.

## Contracts

Examples only. Errors, field rules and error bodies: [api/account.md](../../../api/account.md).

**`GET /accounts/me`**

```http
GET /accounts/me
Authorization: Bearer <access token>
```

```json
200 OK
{ "id": "…", "email": "ada@example.com", "username": "ada", "roles": ["MEMBER"], "type": "MEMBER",
  "status": "ACTIVE", "firstName": "Ada", "lastName": "Lovelace", "phoneNumber": "+639171234567",
  "createdAt": "…", "updatedAt": "…" }
```

Profile fields never set are left out (from the aggregate or MongoDB).

**`PATCH /accounts/me`**

```http
PATCH /accounts/me
Authorization: Bearer <access token>
Content-Type: application/json

{ "phoneNumber": "+639171234567" }
```

`200 OK` with the Account.

**`PATCH /accounts/:id/status`** (admin)

```http
PATCH /accounts/<account id>/status
Authorization: Bearer <admin access token>
Content-Type: application/json

{ "status": "SUSPENDED", "reason": "chargeback" }
```

`200 OK` with the Account, `"status": "SUSPENDED"`.

**Domain events**

```json
MemberAccountProfileUpdated  { "phoneNumber": "+639171234567" }
MemberAccountStatusChanged   { "status": "SUSPENDED", "reason": "chargeback" }
```

**`AuditLogged`** contract: [005 design](../005-reports-and-audit-log/design.md#contracts). `account.updated`
from `PATCH /accounts/me`: actor and target are the member, `changes` the fields sent. `account.status-changed`: actor is the admin,
`changes` is `{ status, reason }`.

## UI

Built from the [design system](../../../ui/design-system.md#patterns).

**Screens**

| Screen | Route | Who sees it | Purpose |
|---|---|---|---|
| Account | `/account` | any signed-in user | See username, email and status; edit first and last name |
| Status control | `/backoffice/accounts`, Status column | admin, `admin-accounts` on | Change an account's status; page layout in [004](../004-backoffice-account-management/design.md#ui) |

**Screen flow**

```mermaid
flowchart LR
    V["Visitor"] -->|"opens /account"| L["Sign in, /login"]
    M["Signed-in user"] -->|"Account link"| A["Account, /account"]
    A -->|"Save"| A
    B["Accounts, /backoffice/accounts"] -->|"pick a status"| B
```

**Wireframes:** `/account`, then one row's status control on the accounts page

```text
┌──────────────────────────────────────┐
│ ada                                  │
│ ada@example.com · (ACTIVE)           │
│                                      │
│ [ alert: why saving failed ]         │
│ First name                           │
│ [ Ada                              ] │
│ Last name                            │
│ [ Lovelace                         ] │
│ [ Save ]  Saved                      │
└──────────────────────────────────────┘

Status column, one row:
┌───────────────┐
│ ACTIVE      ▾ │  options: ACTIVE, SUSPENDED, INACTIVE
└───────────────┘
```

The options are every status except `PENDING` (and `DELETED`, which only Delete sets). A `PENDING` row has no
matching option, so its control shows `ACTIVE` ([backlog](../../backlog.md)).

The title is the username; `(ACTIVE)` is the status badge.

**States:**

- **Loading:** `/account` loads the profile before the page shows; there is no loading view of its own.
- **Empty:** a first or last name never set shows an empty field.
- **Saving:** the button reads "Saving…" and is disabled.
- **Error:** a failed save shows the service's message in the alert above the fields; a failed first load
  shows the router's default error view.
- **Success:** "Saved" appears next to the button and the fields keep the new values.
- **Status control:** a change shows the new status in the row at once (from the response). While any change
  is sent, every status control is disabled. On error the page alert shows the message and the control goes
  back to the old status. A deleted row shows `DELETED`, disabled.
- **No access:** a visitor opening `/account` is sent to `/login`. The status control is on an admin page:
  [004](../004-backoffice-account-management/design.md#ui).

**Accessibility:** follows the [design-system defaults](../../../ui/design-system.md#accessibility). Fields
have labels; each status control is named "Status of {username}".

## Data model

No new records or indexes. Fields this feature writes (records defined in
[001](../001-member-registration/design.md#data-model) and [002](../002-sign-in-and-sessions/design.md#data-model)):

| Record (owner) | Fields |
|---|---|
| `accounts` (account) | `firstName?`, `lastName?`, `phoneNumber?`, `status`, `updatedAt` |
| `credentials` (auth) | `status` (`ACTIVE` / `DISABLED`), `updatedAt` |
| `sessions` (auth) | `revokedAt` on every open session of the account when it is blocked |
