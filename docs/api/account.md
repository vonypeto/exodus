# Account API

Base URL: `http://localhost:3001` (dev). All `/accounts/*` routes need `Authorization: Bearer <access token>`
issued by the auth service.

| Method | Path | Auth | Body / query | Success | Errors |
|---|---|---|---|---|---|
| GET | `/accounts/me` | member | — | `200` Account | `401`, `404` |
| PATCH | `/accounts/me` | member | `{ firstName?, lastName?, phoneNumber? }` | `200` Account | `400`, `410` deleted |
| GET | `/accounts` | admin | `?first=20&after=<cursor>&status=ACTIVE&email=ada` | `200` `{ edges: [{ node, cursor }], pageInfo: { hasNextPage, endCursor } }` | `400` `INVALID_CURSOR`, `403` |
| GET | `/accounts/:id` | admin | — | `200` Account | `400` bad id, `404` |
| PATCH | `/accounts/:id/status` | admin | `{ status, reason? }` | `200` Account (publishes `AccountStatusChanged`) | `400`, `404`, `410` |
| POST | `/internal/accounts` | `x-internal-api-key` | `{ id, email, username }` | `201` Account (idempotent on `id`) | `401`, `409` id reused |
| GET | `/internal/accounts/:id` | `x-internal-api-key` | — | `200` Account | `401`, `404` |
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

`/internal/*` is service-to-service only: never route it through the public ingress.
