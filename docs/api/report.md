# Report API

Base URL: `http://localhost:3003` (dev; the web app calls it as `/api/report/...`). Every route except `/health`
needs an admin access token (`Authorization: Bearer <access token>`) issued by the auth service.

| Method | Path | Auth | Query | Success | Errors |
|---|---|---|---|---|---|
| GET | `/reports/accounts/summary` | admin | `?days=30` (1–366) | `200` AccountSummary | `400`, `401`, `403` |
| GET | `/reports/audit` | admin | `?first=20&after=<cursor>` (newest first) | `200` `{ edges: [{ node: AuditEntry, cursor }], pageInfo: { hasNextPage, endCursor } }` | `400`, `401`, `403` |
| GET | `/health` | public | — | `200` | — |

Query values: `days` 1–366 (default 30; UTC days including today); `first` 1–100 (default 20); `after` the
22-character `endCursor` of a previous page. A value out of range or of the wrong shape is `400`.

**AccountSummary** (`total` and `byStatus` cover all accounts; `registrationsByDay` the last `days` UTC days,
oldest first, days without registrations omitted)

```json
{
  "total": 42,
  "byStatus": { "ACTIVE": 40, "SUSPENDED": 1, "DELETED": 1 },
  "registrationsByDay": [{ "day": "2026-12-15", "count": 3 }, { "day": "2026-12-16", "count": 5 }]
}
```

**AuditEntry** (from the `AuditLogged` async event; `actor` is `null` for self-registration)

```json
{
  "id": "…", "actor": "Ci4dQoMYFufAAL6YVMctP", "action": "account.status-changed",
  "target": "Ci4dQoMYFufAAL6YVMctQ", "changes": { "status": "SUSPENDED", "reason": "spam" },
  "at": "2026-12-16T02:40:00.000Z"
}
```

Actions: `account.created`, `account.updated`, `account.status-changed`, `account.deleted`. `changes` holds the
changed fields, never secrets. Both data sets are eventually consistent: a change appears once the report's
projection or async-event workload has processed it ([ADR 0010](../adr/0010-report-projection-and-audit-async-event.md)).
