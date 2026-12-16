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
| Account | `/account` | any signed-in user | See username, email and status; edit first and last name and phone number |
| Status control | `/backoffice/accounts`, Status column | admin, `admin-accounts` on | Change an account's status after a confirm step; page layout in [004](../004-backoffice-account-management/design.md#ui) |

**Screen flow**

```mermaid
flowchart LR
    V["Visitor"] -->|"opens /account"| L["Sign in, /login"]
    M["Signed-in user"] -->|"Account link"| A["Account, /account"]
    A -->|"Save"| A
    B["Accounts, /backoffice/accounts"] -->|"pick a status"| C["Confirm row under the account"]
    C -->|"Change status"| B
    C -->|"Cancel or Escape"| B
```

**Wireframes:** `/account`, then one row's status control and its confirm row on the accounts page

```text
┌──────────────────────────────────────┐
│ Your account                    (h1) │
│ ada · ada@example.com · (Active)     │
│                                      │
│ [ alert: why saving failed ]         │
│ First name                           │
│ [ Ada                              ] │
│ Last name                            │
│ [ Lovelace                         ] │
│ Phone number                         │
│ [ +44 20 7946 0958                 ] │
│ International format, for example    │
│ +44 20 7946 0958.                    │
│ [ Save ]  Saved                      │
└──────────────────────────────────────┘

Status column, one row, then the confirm row that opens under it:
┌───────────────┐
│ Active      ▾ │  options: Active, Suspended, Inactive (a pending row also lists Pending)
└───────────────┘
│ Change ada from Active to Suspended? They can no longer sign in.                 │
│ Reason (optional)                                                                │
│ [ spam                 ]   [ Change status ]  [ Cancel ]                         │
```

`(Active)` is the status badge. The status options are Active, Suspended and Inactive; a `PENDING` row also
lists Pending first, so its control shows its real status. Deleted is never offered (only Delete sets it).

**States:**

- **Loading:** `/account` shows its title and an announced "Loading…" until the profile arrives.
- **Empty:** a first name, last name or phone number never set shows an empty field.
- **Saving:** the button reads "Saving…" and is disabled.
- **Error:** a failed save shows a plain sentence in the alert above the fields (an invalid phone number:
  "Enter the phone number in international format, starting with + and the country code."). A failed first
  load shows the error with "Try again". A failed background refresh keeps the form and any unsaved edits
  and shows "Showing the last loaded details." with the error.
- **Success:** "Saved" appears next to the button (announced) and the fields keep the new values. A cleared
  phone number that was saved before is removed (sent as `null`).
- **Status control:** picking a status changes nothing yet: a confirm row opens under the account with the
  change and its consequence ("They can no longer sign in." or "They can sign in."), an optional reason (sent
  to the audit log only when given) and "Change status" / "Cancel". Focus moves to the reason; Enter
  confirms, Escape or Cancel closes the row and returns focus to the select. While the change is sent the
  button reads "Changing…" and every status control is disabled; on success the row shows the new status at
  once (from the response) and focus returns to its select. On error the page alert shows the message and
  the confirm row stays open. A deleted row shows "Deleted", disabled.
- **No access:** a visitor opening `/account` is sent to `/login`. The status control is on an admin page:
  [004](../004-backoffice-account-management/design.md#ui).

**Accessibility:** follows the [design-system defaults](../../../ui/design-system.md#accessibility). "Your
account" is the page's `h1` (tab: "Your account · Exodus"). Fields have labels; the phone hint is tied to its
input; "Saved" and "Loading…" are announced (`role="status"`). Each status control is named "Status for
{username}" and the reason input has the label "Reason (optional)".

## Data model

No new records or indexes. Fields this feature writes (records defined in
[001](../001-member-registration/design.md#data-model) and [002](../002-sign-in-and-sessions/design.md#data-model)):

| Record (owner) | Fields |
|---|---|
| `accounts` (account) | `firstName?`, `lastName?`, `phoneNumber?`, `status`, `updatedAt` |
| `credentials` (auth) | `status` (`ACTIVE` / `DISABLED`), `updatedAt` |
| `sessions` (auth) | `revokedAt` on every open session of the account when it is blocked |
