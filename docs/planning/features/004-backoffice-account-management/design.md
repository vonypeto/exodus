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

All three set: create once; any missing: skip. A password shorter than 12 characters stops the account
service at startup. The email and username skip the registration input rules, so keep them within those
rules yourself ([api/account.md](../../../api/account.md)).

**`AuditLogged`** contract: [005 design](../005-reports-and-audit-log/design.md#contracts). `changes` per action:
`account.updated` the fields sent, `account.deleted` `{}`.

## UI

Built from the [design system](../../../ui/design-system.md#patterns).

**Mockups:** [`ui/features/004-backoffice-account-management/`](../../../ui/features/004-backoffice-account-management/README.md)
(approved: `accounts.html`, matches the current page).

**Screens**

| Screen | Route | Who sees it | Purpose |
|---|---|---|---|
| Accounts | `/backoffice/accounts` | admin, `admin-accounts` on | Create, search, filter, edit, change status and delete accounts |
| Delete confirmation | browser dialog on that page | admin | Confirm a delete |

**Screen flow**

```mermaid
flowchart LR
    H["Home, /"] -->|"admin"| P["Accounts, /backoffice/accounts"]
    P -->|"Edit"| E["Row in edit mode"]
    E -->|"Save, Enter, Cancel or Escape"| P
    P -->|"pick a status"| S["Confirm row"]
    S -->|"Change status, Cancel or Escape"| P
    P -->|"Delete"| C["Confirm dialog"]
    C -->|"OK or Cancel"| P
    M["Member, or flag off"] -->|"opens the page"| A["Account, /account"]
    V["Visitor"] -->|"opens the page"| L["Sign in, /login"]
```

**Wireframe:** `/backoffice/accounts`, then a row in edit mode, the status confirm row and the delete dialog

```text
Accounts (h1)
┌────────────────────────────────────────────────────────────────────────────────┐
│ New account                                                                    │
│ The new member can sign in a moment after the account is created.              │
│ [ alert: why the create failed ]                                               │
│ Email              Username           Password           Role                  │
│ [              ]   [              ]   [              ]   [ Member   ▾ ]        │
│                                       At least 12 characters.                  │
│ [ Create account ]  Created grace. They can sign in in a moment.               │
└────────────────────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────────────────────────┐
│ All accounts                     [ Search by email    ]  [ All statuses   ▾ ]  │
│                                  Type at least 3 characters                    │
│ [ alert: why the last request failed ]  [ Try again ] (failed first load only) │
│ Deleted bob.                                                                   │
│ Username   Email              Name           Status           Actions          │
│ ada        ada@example.com    Ada Lovelace   [ Active    ▾ ]  [Edit] [Delete]  │
│ pat        pat@example.com    —              [ Pending   ▾ ]  [Edit] [Delete]  │
│ bob        bob@example.com    —              [ Deleted   ▾ ]  [Edit] [Delete]  │
│                                 [ Load more ]                                  │
└────────────────────────────────────────────────────────────────────────────────┘

Row in edit mode:
│ ada   ada@example.com   [ Ada ] [ Lovelace ]   (Active)   [Save] [Cancel]      │
│                         [ +44 20 7946 0958  ]                                  │

Status confirm row (under the account's row):
│ Change ada from Active to Suspended? They can no longer sign in.               │
│ Reason (optional)                                                              │
│ [                      ]   [ Change status ]  [ Cancel ]                       │

┌───────────────────────────────────────────┐
│ Delete ada? They can no longer sign in.   │
│                       [ Cancel ]  [ OK ]  │
└───────────────────────────────────────────┘
```

The search hint shows only while 1 or 2 characters are typed. The filter offers "All statuses", Active,
Pending, Suspended, Inactive and Deleted. The status control and its confirm row:
[003](../003-account-profile-and-status/design.md#ui). In a `DELETED` row the status control, "Edit" and
"Delete" are disabled.

**States:**

- **Loading:** the table shows one announced row, "Loading…". "Load more" reads "Loading…" and is disabled
  while the next page loads (announced as "Loading more accounts…").
- **Empty:** after a successful load, "No accounts." or, with a search or filter, "No accounts match."
- **Search:** searches emails by part from 3 characters, 300 ms after typing stops; fewer characters send
  no search and show "Type at least 3 characters". A new search or filter starts again from the first page
  and closes any open edit or confirm row.
- **Error:** a plain message in the alert above the table for the list, edit, status change or delete; a
  failed first load adds "Try again". Starting a new edit, status change or delete clears an old row error.
  An account deleted elsewhere (`410`): "This account has been deleted.", its row closes, focus moves to
  "All accounts" and the list reloads.
- **Create:** field rules are checked in the app first, with the `/register` messages under the fields; the
  password shows "At least 12 characters." before any submit. The button reads "Creating…" and is disabled.
  A create error shows in the alert above the create fields. On success the form clears, "Created
  {username}. They can sign in in a moment." is announced, and the new account is put first in every loaded
  list it matches, although the list (a projection) has not caught up yet.
- **Edit:** focus moves to "First name"; Enter saves, Escape or Cancel leaves edit mode. While saving, "Save"
  reads "Saving…" and both buttons are disabled; on success the row shows the response and focus returns to
  its "Edit" button. Inputs keep the `/account` limits (names 100, phone 32 characters); a cleared phone
  number that was saved before is removed.
- **Delete:** the dialog asks "Delete {username}? They can no longer sign in."; OK shows the row as Deleted
  at once, announces "Deleted {username}." and moves focus to "All accounts"; Cancel changes nothing.
- **More pages:** "Load more" shows only while another page exists.
- **No access:** a visitor is sent to `/login`; a member, or an admin with `admin-accounts` off, to `/account`.

**Accessibility:** follows the [design-system defaults](../../../ui/design-system.md#accessibility).
"Accounts" is the page's `h1` (tab: "Accounts · Exodus"); "New account" and "All accounts" are `h2`. The
search box is named "Search by email" (its hint is tied to it), the filter "Filter by status", each status
control "Status for {username}", and the row buttons "Edit {username}" and "Delete {username}". The edit
inputs are named "First name", "Last name" and "Phone number" (the format is in its tooltip and
placeholder). The delete dialog is the browser's own, so it works with the keyboard.

## Data model

None of its own: the account read model and event stream belong to
[001](../001-member-registration/design.md#data-model) and [003](../003-account-profile-and-status/design.md#data-model).
