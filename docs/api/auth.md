# Auth API

Base URL: `http://localhost:3002` (dev). JSON bodies. Errors: `{ statusCode, message, error }`.

| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/auth/register` | public | `{ email, username, password }` | `201` TokenPair | `400` validation, `409` taken, `503` account service down |
| POST | `/auth/login` | public | `{ identifier, password }` (email or username) | `200` TokenPair | `401` invalid, `403` disabled, `429` throttled (`Retry-After`) |
| POST | `/auth/refresh` | public | `{ refreshToken }` | `200` TokenPair (rotated) | `401` invalid/reused/expired, `403` disabled |
| POST | `/auth/logout` | Bearer | — | `204` | `401` |
| GET | `/auth/me` | Bearer | — | `200` `{ id, email, username, roles, status }` | `401` |
| GET | `/.well-known/jwks.json` | public | — | `200` `{ keys: [ES256 public JWK] }` (cached 5 min) | — |
| GET | `/health` | public | — | `200` `{ status: "ok" }` | — |

**TokenPair**

```json
{ "tokenType": "Bearer", "accessToken": "<JWT>", "expiresIn": 900, "refreshToken": "<sessionId>.<secret>" }
```

Validation: email ≤ 254 chars; username `^[a-zA-Z0-9_.-]{3,32}$` (stored lower-case); password 12–128 chars.

Access-token claims: `sub` (account id), `sid` (session id), `roles`, `typ: "access"`, `iss`, `aud`, `iat`,
`exp`, `jti`; header `alg: ES256`, `typ: at+jwt`, `kid`.
