# Account API

Base URL: `http://localhost:3001` (dev). Every route except `POST /accounts/register` and `/health` needs
`Authorization: Bearer <access token>` issued by the auth service.

| Method | Path | Auth | Body / query | Success | Errors |
|---|---|---|---|---|---|
| POST | `/accounts/register` | public | `{ email, username, password }` | `201` Account | `400`, `409` `IDENTITY_TAKEN` |
| POST | `/accounts` | admin | `{ email, username, password, roles? }` | `201` Account | `400`, `403`, `409` `IDENTITY_TAKEN` |
| GET | `/accounts/me` | member | — | `200` Account | `401`, `404` |
| PATCH | `/accounts/me` | member | `{ firstName?, lastName?, phoneNumber? }` | `200` Account | `400`, `410` deleted |
| GET | `/accounts` | admin | `?first=20&after=<cursor>&status=ACTIVE&email=ada` | `200` `{ edges: [{ node, cursor }], pageInfo: { hasNextPage, endCursor } }` | `400` `INVALID_CURSOR`, `403` |
| GET | `/accounts/:id` | admin | — | `200` Account | `400` bad id, `404` |
| PATCH | `/accounts/:id` | admin | `{ firstName?, lastName?, phoneNumber? }` | `200` Account | `400`, `404`, `410` deleted |
| PATCH | `/accounts/:id/status` | admin | `{ status, reason? }` | `200` Account (auth's projection disables or re-enables sign-in) | `400`, `404`, `410` |
| DELETE | `/accounts/:id` | admin | — | `200` Account with status `DELETED` (soft delete; sign-in blocked by auth's projection) | `400`, `404` (deleting again returns `200`) |
| GET | `/health` | public | — | `200` | — |

**Account**

```json
{
  "id": "Ci4dQoMYFufAAL6YVMctP", "email": "ada@example.com", "username": "ada",
  "type": "MEMBER", "roles": ["MEMBER"], "status": "ACTIVE",
  "firstName": "Ada", "lastName": null, "phoneNumber": null,
  "createdAt": "2026-12-16T02:40:00.000Z", "updatedAt": "2026-12-16T02:40:00.000Z"
}
```

Registration: email ≤ 254 chars; username `^[a-zA-Z0-9_.-]{3,32}$`; both stored lower-case; password 12–128
chars; `roles` (admin only) are `AccountRole` values. Both create routes run the same aggregate command, return
no tokens and dispatch `AccountCreated` (side effects only). Sign in with `POST /auth/login` once auth's
projection has created the credential (a `401` right after registering is expected for a moment).

Audit: every create, profile update (own or admin), status change and delete also dispatches `AuditLogged`
(actor, action, target, changed fields) to the report service ([api/report.md](report.md)). A failed dispatch is
logged; the request still succeeds.
