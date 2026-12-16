# 002 — Sign-in and sessions: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>web app, tokens in sessionStorage"] -->|"/api/auth/auth/*"| AUTH["auth app"]
    B -->|"/api/account/*, /api/report/* (Bearer)"| SVC["account, report apps<br/>@exodus/auth-guard"]
    AUTH --> CRED[("credentials")]
    AUTH --> SESS[("sessions")]
    AUTH --> R[("Redis<br/>failure counters")]
    SVC -->|"GET /.well-known/jwks.json<br/>(cached)"| AUTH
```

## Flows

### Sign in

```mermaid
sequenceDiagram
    autonumber
    actor M as Member (web /login)
    participant A as auth app
    participant R as Redis
    participant DB as auth DB
    M->>A: POST /auth/login {identifier, password}
    A->>R: failures for the identifier
    alt 5 or more in the window
        A-->>M: 429 TOO_MANY_ATTEMPTS (Retry-After)
    else allowed
        A->>DB: credential by email (identifier has @) or username
        A->>A: verify scrypt hash (dummy hash if not found)
        alt not found or wrong password
            A->>R: count failure (15-minute window)
            A-->>M: 401 INVALID_CREDENTIALS
        else credential DISABLED
            A-->>M: 403 ACCOUNT_DISABLED
        else valid
            A->>R: clear failures
            A->>DB: rehash if weaker settings, insert session (family = its id, expires in 7 days)
            A-->>M: 200 TokenPair
        end
    end
    M->>M: store tokens, open / (members → /account, admins → /backoffice/accounts)
```

### Refresh and reuse detection

```mermaid
sequenceDiagram
    autonumber
    participant W as web app (lib/api.ts)
    participant S as any service
    participant A as auth app
    participant DB as auth DB
    W->>S: GET /api/account/accounts/me (expired access token)
    S-->>W: 401
    W->>A: POST /auth/refresh {refreshToken} (one at a time)
    A->>DB: session by id, compare secret hash
    alt unknown session or wrong secret
        A-->>W: 401 INVALID_REFRESH_TOKEN
    else session already revoked (reuse)
        A->>DB: revoke every session of the family
        A-->>W: 401 INVALID_REFRESH_TOKEN
    else session expired
        A-->>W: 401 INVALID_REFRESH_TOKEN
    else credential not ACTIVE
        A->>DB: revoke the family
        A-->>W: 403 ACCOUNT_DISABLED
    else valid
        A->>DB: set revokedAt, replacedBy where revokedAt is null
        alt another refresh won
            A->>DB: revoke the family
            A-->>W: 401 INVALID_REFRESH_TOKEN
        else rotated
            A->>DB: insert next session (same family)
            A-->>W: 200 TokenPair
            W->>S: retry with the new access token
            S-->>W: 200
        end
    end
    Note over W: any refresh failure: forget the tokens and show the error
```

### Sign out

`POST /auth/logout` with the access token sets `revokedAt` on the token's session (`sid`) and returns `204`. The
web app ignores errors, clears the stored tokens and its query cache, and opens `/login`.

## Contracts

Examples only. Error codes, access-token claims and error bodies for every route:
[api/auth.md](../../../api/auth.md).

**`POST /auth/login`** (public)

```http
POST /auth/login
Content-Type: application/json

{ "identifier": "ada@example.com", "password": "correct horse battery" }
```

```json
200 OK
{ "tokenType": "Bearer", "accessToken": "<JWT>", "expiresIn": 900, "refreshToken": "<session id>.<secret>" }
```

**`POST /auth/refresh`** (public)

```http
POST /auth/refresh
Content-Type: application/json

{ "refreshToken": "<session id>.<secret>" }
```

`200 OK` with a new TokenPair.

**`POST /auth/logout`**

```http
POST /auth/logout
Authorization: Bearer <access token>
```

`204 No Content`.

**`GET /auth/me`**

```http
GET /auth/me
Authorization: Bearer <access token>
```

```json
200 OK
{ "id": "…", "email": "ada@example.com", "username": "ada", "roles": ["MEMBER"], "status": "ACTIVE" }
```

**`GET /.well-known/jwks.json`** (public, `Cache-Control: public, max-age=300`)

```json
200 OK
{ "keys": [{ "kty": "EC", "crv": "P-256", "x": "…", "y": "…", "kid": "auth-1", "alg": "ES256", "use": "sig" }] }
```

## UI

Built from the [design system](../../../ui/design-system.md#patterns); the header and every route are in the
[navigation map](../../../ui/design-system.md#navigation-map).

**Screens**

| Screen | Route | Who sees it | Purpose |
|---|---|---|---|
| Sign in | `/login` | visitor | Sign in with email or username and password |
| Header: "Sign out" | every page | signed-in user | End the session |
| Home | `/` | everyone | Redirect only, no screen of its own |

**Screen flow**

```mermaid
flowchart LR
    H["Home, /"] -->|"signed out"| L["Sign in, /login"]
    H -->|"member"| A["Account, /account"]
    H -->|"admin"| B["Accounts, /backoffice/accounts"]
    B -->|"admin-accounts off"| A
    L -->|"Sign in"| H
    L -->|"Create one"| R["Create an account, /register"]
    P["Any page, signed in"] -->|"Sign out"| L
    P -->|"session ended, next navigation"| L
```

**Wireframes:** `/login`, then the header signed in and signed out (links that depend on flags:
[006](../006-feature-flags/design.md#ui))

```text
┌──────────────────────────────────────┐
│ Sign in                              │
│ No account? Create one               │
│                                      │
│ [ alert: why sign-in failed ]        │
│ Email or username                    │
│ [                                  ] │
│ Password                             │
│ [                                  ] │
│ [             Sign in              ] │
└──────────────────────────────────────┘

┌──────────────────────────────────────────────────────────┐
│ Exodus  Account  Backoffice  Reports        [ Sign out ] │
└──────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────┐
│ Exodus                                           Sign in │
└──────────────────────────────────────────────────────────┘
```

**States:**

- **Checking:** an empty field shows "Enter your email or username" or "Enter your password" under it; nothing
  is sent.
- **Loading:** the button reads "Signing in…" and is disabled.
- **Error:** a refused sign-in (wrong password, disabled account, too many attempts) shows the service's
  message in the alert.
- **Success:** the app opens `/`, which sends members to `/account` and admins to `/backoffice/accounts` (or
  `/account` when `admin-accounts` is off).
- **Sign out:** "Sign out" calls logout (errors ignored), forgets the tokens and cached data, and opens
  `/login`; the header then shows "Sign in".
- **Session expired:** an expired access token is renewed once and the request retried, unseen. If renewal
  fails, the tokens are forgotten and the page shows the request's error; the header keeps its signed-in
  links until the next navigation, and a guarded page then sends the user to `/login`.
- **No access:** none; `/login` is public. A signed-in user can open it too.

**Accessibility:** follows the [design-system defaults](../../../ui/design-system.md#accessibility). Both
fields have labels and `autocomplete` (`username`, `current-password`); field errors are tied to their input
and focus moves to the first invalid field; "Sign out" is a real button.

## Data model

`sessions` (auth DB), one document per refresh-token generation:

| Field | Meaning |
|---|---|
| `id` | Session id, first part of the refresh token; the access token's `sid` |
| `account` | Account (= credential) id |
| `family` | Id of the first session of the sign-in; shared by every rotation |
| `secretHash` | SHA-256 of the refresh secret (the secret is never stored) |
| `createdAt`, `expiresAt` | `expiresAt` = creation + 7 days |
| `revokedAt?`, `replacedBy?` | Set on rotation, logout, reuse or account block |
| `ip?`, `userAgent?` | Client of the request that created it |

Indexes: `account`, `family`, TTL on `expiresAt` (expired sessions are deleted).

Redis: `auth:login-failures:<lower-cased identifier>`, a counter that expires 15 minutes after the first failure.
Credentials: [001](../001-member-registration/design.md#data-model).
