# Account API

Base URL: `http://localhost:3001` (dev). Every route except `POST /accounts/register` and `/health` needs
`Authorization: Bearer <access token>` issued by the auth service: no or an invalid token is `401`, a member on
an admin route is `403`. Domain errors (the codes below) have the body `{ error: { code, message } }`;
validation, guard and plain `404` errors use Nest's `{ statusCode, message, error }`.

| Method | Path | Auth | Body / query | Success | Errors |
|---|---|---|---|---|---|
| POST | `/accounts/register` | public | `{ email, username, password }` | `201` Account | `400`, `409` `IDENTITY_TAKEN` |
| POST | `/accounts` | admin | `{ email, username, password, roles? }` | `201` Account | `400`, `401`, `403`, `409` `IDENTITY_TAKEN` |
| GET | `/accounts/me` | member | — | `200` Account | `401`, `404` |
| PATCH | `/accounts/me` | member | `{ firstName?, lastName?, phoneNumber? }` | `200` Account | `400`, `401`, `404` `ACCOUNT_NOT_FOUND`, `410` `ACCOUNT_DELETED` |
| GET | `/accounts` | admin | `?first=20&after=<cursor>&status=ACTIVE&email=ada` | `200` `{ edges: [{ node, cursor }], pageInfo: { hasNextPage, endCursor } }` | `400` (see below), `401`, `403` |
| GET | `/accounts/:id` | admin | — | `200` Account | `400` bad id, `401`, `403`, `404` |
| PATCH | `/accounts/:id` | admin | `{ firstName?, lastName?, phoneNumber? }` | `200` Account | `400`, `401`, `403`, `404` `ACCOUNT_NOT_FOUND`, `410` `ACCOUNT_DELETED` |
| PATCH | `/accounts/:id/status` | admin | `{ status, reason? }` | `200` Account (auth's projection disables or re-enables sign-in) | `400`, `401`, `403`, `404` `ACCOUNT_NOT_FOUND`, `410` `ACCOUNT_DELETED` |
| DELETE | `/accounts/:id` | admin | — | `200` Account with status `DELETED` (soft delete; sign-in blocked by auth's projection; deleting again returns `200`) | `400`, `401`, `403`, `404` `ACCOUNT_NOT_FOUND` |
| GET | `/health` | public | — | `200` | — |

`GET /accounts`: `first` 1–100 (default 20), `email` 3–100 characters. An `after` that is not 22 base64url
characters fails validation (`400` with Nest's body); a 22-character value that does not decode to an id is
`400` `INVALID_CURSOR`.

`GET /accounts/me` and `GET /accounts/:id` read the read model, or the aggregate if the account is not projected
yet; their `404` has no domain code.

Profile updates (`PATCH /accounts/me`, `PATCH /accounts/:id`): only the fields sent change. `firstName` and
`lastName` up to 100 characters, `phoneNumber` a valid international number. Any other field, an invalid value or
a bad id is `400`.

Status change (`PATCH /accounts/:id/status`): `status` is an `AccountStatus` value; `reason`, if sent, is
1–500 characters. A bad id, an unknown status or an empty or too long reason is `400`.

**Account**

```json
{
  "id": "Ci4dQoMYFufAAL6YVMctP", "email": "ada@example.com", "username": "ada",
  "type": "MEMBER", "roles": ["MEMBER"], "status": "ACTIVE", "firstName": "Ada",
  "createdAt": "2026-12-16T02:40:00.000Z", "updatedAt": "2026-12-16T02:40:00.000Z"
}
```

`firstName`, `lastName` and `phoneNumber` are left out until set.

Registration: email ≤ 254 chars; username `^[a-zA-Z0-9_.-]{3,32}$`; both stored lower-case; password 12–128
chars; `roles` (admin only) are `AccountRole` values. An invalid value or any other field (such as `roles` on
`POST /accounts/register`) is `400`. Both create routes run the same aggregate command, return
no tokens and dispatch `AccountCreated` (side effects only). Sign in with `POST /auth/login` once auth's
projection has created the credential (a `401` right after registering is expected for a moment).

Audit: every create, profile update (own or admin), status change and delete also dispatches `AuditLogged`
(actor, action, target, changed fields) to the report service ([api/report.md](report.md)). Setting the status
an account already has, or deleting it twice, changes nothing and sends nothing. The predefined admin
(`BOOTSTRAP_ADMIN_*`) is created at startup without `AccountCreated` or `AuditLogged`. A failed dispatch is
logged; the request still succeeds.
