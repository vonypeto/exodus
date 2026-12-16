# 005 — Reports and audit log: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

Messaging basics: [architecture/messaging.md](../../../architecture/messaging.md).

```mermaid
flowchart LR
    W["Reports page<br/>/backoffice/reports"] -->|"/api/report/*"| N["web origin"]
    N --> RA["report app<br/>--mode app"]
    ACC["account app"] -->|domain events| ES[("event store")]
    ES -->|stream| K{{"Kafka"}}
    ACC -->|"AuditLogged (report)"| K
    K --> RP["report projection<br/>--mode projection --projections account"]
    K --> RC["report async-event<br/>--mode asyncevent"]
    RP --> RDB[("report_accounts")]
    RC --> AUD[("audit_logs")]
    RA --> RDB
    RA --> AUD
```

## Flows

**Read model** (AC1–AC4)

```mermaid
sequenceDiagram
    participant A as account app
    participant ES as event store / stream
    participant P as report projection
    participant DB as report_accounts
    A->>ES: MemberAccountCreated (aggregate id, timestamp)
    ES->>P: MemberAccountCreated
    P->>DB: insert {id, status: ACTIVE, createdAt}
    Note over P,DB: duplicate id (replay): ignored
    A->>ES: MemberAccountStatusChanged {status}
    ES->>P: MemberAccountStatusChanged
    P->>DB: update status, updatedAt
```

**Audit log** (AC6–AC7)

```mermaid
sequenceDiagram
    participant A as account app
    participant K as Kafka (async-event-report)
    participant C as report async-event
    participant DB as audit_logs
    A->>K: AuditLogged {id, payload: {actor, action, target, changes}, timestamp}
    K->>C: AuditLogged
    C->>C: skip if id seen in the last 24 h
    C->>DB: insert {id: event id, actor, action, target, changes, at}
    Note over C,DB: duplicate id: ignored
```

**Reports page** (AC8–AC13)

```mermaid
sequenceDiagram
    participant W as Reports page
    participant R as report app
    W->>R: GET /reports/accounts/summary?days=7
    R-->>W: 200 AccountSummary
    W->>R: GET /reports/audit?first=20
    R-->>W: 200 {edges, pageInfo}
    W->>R: GET /reports/audit?first=20&after={endCursor} ("Load more")
    R-->>W: 200 {edges, pageInfo}
```

## Contracts

Both routes need an admin access token. Examples only: errors and query value ranges are in
[api/report.md](../../../api/report.md).

**`GET /reports/accounts/summary`** (query: `days`)

```http
GET /reports/accounts/summary?days=7
```

```json
200 OK
{ "total": 4, "byStatus": { "ACTIVE": 3, "SUSPENDED": 1 },
  "registrationsByDay": [{ "day": "2026-12-15", "count": 2 }, { "day": "2026-12-16", "count": 1 }] }
```

A status with no accounts is absent from `byStatus` (the page shows 0).

**`GET /reports/audit`** (query: `first`, `after`; newest first)

```http
GET /reports/audit?first=2
```

```json
200 OK
{ "edges": [{ "node": { "id": "…", "actor": "Ci4dQoMYFufAAL6YVMctP", "action": "account.deleted",
                        "target": "Ci4dQoMYFufAAL6YVMctQ", "changes": {}, "at": "2026-12-16T02:40:00.000Z" },
              "cursor": "…" }],
  "pageInfo": { "hasNextPage": true, "endCursor": "…" } }
```

**`AuditLogged`** (async event, dispatched by account to context `report`)

```json
{ "id": "<event id>", "type": "AuditLogged", "timestamp": "2026-12-16T02:40:00.000Z",
  "payload": { "actor": "Ci4dQoMYFufAAL6YVMctP", "action": "account.status-changed",
               "target": "Ci4dQoMYFufAAL6YVMctQ", "changes": { "status": "SUSPENDED", "reason": "spam" } } }
```

`actor` is `null` for self-registration. `action`: `account.created`, `account.updated`,
`account.status-changed`, `account.deleted`. `changes` never holds secrets.

## Data model

Two independent records (no relation).

| Record | Fields | Indexes |
|---|---|---|
| `report_accounts` | `id` (account id), `status`, `createdAt` (from the event), `updatedAt` | `status`, `createdAt` |
| `audit_logs` | `id` (the `AuditLogged` event id), `actor` (nullable), `action`, `target`, `changes` (object / `jsonb`, default `{}`), `at` | `target` |

PostgreSQL names the columns `created_at`, `updated_at`, `actor_id`, `target_id`. Both drivers: the
migrations listed in the [plan](plan.md#where-it-lives).
