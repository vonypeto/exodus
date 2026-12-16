# Auth API

Base URL: `http://localhost:3002` (dev). JSON bodies. Domain errors (the codes below) have the body
`{ error: { code, message } }`; validation (`400`) and token-guard (`401`) errors use Nest's
`{ statusCode, message, error }`.

| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/auth/login` | public | `{ identifier, password }` (email or username, case-insensitive) | `200` TokenPair | `400`, `401` `INVALID_CREDENTIALS`, `403` `ACCOUNT_DISABLED`, `429` `TOO_MANY_ATTEMPTS` (`Retry-After`) |
| POST | `/auth/refresh` | public | `{ refreshToken }` | `200` TokenPair (rotated) | `400`, `401` `INVALID_REFRESH_TOKEN` (invalid, reused or expired), `403` `ACCOUNT_DISABLED` |
| POST | `/auth/logout` | Bearer | — | `204` | `401` |
| GET | `/auth/me` | Bearer | — | `200` `{ id, email, username, roles, status }` | `401` (`INVALID_CREDENTIALS` if the credential is missing) |
| GET | `/.well-known/jwks.json` | public | — | `200` `{ keys: [ES256 public JWK] }` (cached 5 min) | — |
| GET | `/health` | public | — | `200` `{ status: "ok" }` | — |

**TokenPair**

```json
{ "tokenType": "Bearer", "accessToken": "<JWT>", "expiresIn": 900, "refreshToken": "<sessionId>.<secret>" }
```

Members register on the account service ([`POST /accounts/register`](account.md)). Auth creates the
credential from the account's `MemberAccountCreated` event, so login can return `401` for a moment right after
registering.

Access-token claims: `sub` (account id), `sid` (session id), `roles`, `typ: "access"`, `iss`, `aud`, `iat`,
`exp`, `jti`; header `alg: ES256`, `typ: at+jwt`, `kid`.
