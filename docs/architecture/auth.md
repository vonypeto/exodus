# Authentication design

## Responsibilities

| Concern | Owner | Storage |
|---|---|---|
| Registration, identity profile, lifecycle (active/suspended/deleted) | account | event store + `accounts` read model |
| Credentials (password hash), roles for tokens | auth | `credentials` (projection of account events) |
| Sessions / refresh tokens | auth | `sessions` |
| Token signing keys | auth | `AUTH_JWT_PRIVATE_KEY` (secret manager) |

## Credentials from account events

Members register on the account service (`POST /accounts/register`, or `POST /accounts` by an admin). It hashes
the password with scrypt (`@exodus/password-hasher`) and emits `MemberAccountCreated` with `passwordHash`; a
plaintext password never enters an event. Auth runs `--mode projection --projections account`
(`apps/auth/src/apps/account-projection/`, projection id `auth.projection.account`); the account service's
projection broker routes the events to it:

| Event | Auth projection |
|---|---|
| `MemberAccountCreated` | `AuthService.createCredential` (`ACTIVE`; idempotent on id; an identity already used by another id is logged and skipped) |
| `MemberAccountStatusChanged` | blocked status → credential `DISABLED`, every session revoked; `ACTIVE` → enabled |

A new member can sign in once the projection has run; until then `POST /auth/login` returns `401`. Trade-off of
the hash in the event store: [ADR 0003](../adr/0003-auth-owns-credentials.md).

## Tokens

| Token | Format | Lifetime | Stored as |
|---|---|---|---|
| Access | JWT, ES256, header `typ: at+jwt`, claims `sub, sid, roles, typ: access, iss, aud, jti` | 15 min (`AUTH_ACCESS_TOKEN_TTL_SECONDS`) | not stored |
| Refresh | opaque `<sessionId>.<32 random bytes base64url>` | 7 days (`AUTH_REFRESH_TOKEN_TTL_SECONDS`) | SHA-256 of the secret |

- **Asymmetric keys**: only auth holds the private key; every service verifies with
  `GET /.well-known/jwks.json` (`AuthGuardModule.forRemoteJwks()`), so a compromised downstream service
  cannot mint tokens.
- **Typed tokens**: guards require `typ: access` and the `at+jwt` header — a refresh token can't be used as an
  access token.
- **Key rotation**: publish the new key in the JWKS (new `kid`) before signing with it; keep the old key in the
  set until all access tokens signed by it have expired (≥ 15 min).

## Refresh rotation and reuse detection

```mermaid
stateDiagram-v2
    [*] --> Active: login (new family)
    Active --> Rotated: refresh (compare-and-set revokedAt = null)
    Rotated --> [*]: replacedBy = next session
    Active --> Revoked: logout / account disabled
    Rotated --> FamilyRevoked: old token presented again (reuse = theft signal)
    FamilyRevoked --> [*]: every session in the family revoked
```

Rotation is a compare-and-set (`updateMany({ id, revokedAt: null }, …)`), so two concurrent refreshes with
the same token cannot both succeed — the loser is treated as reuse.

## Password handling

- scrypt via `@exodus/password-hasher` (shared by account, which hashes, and auth, which verifies):
  `N=2^15, r=8, p=3` (OWASP; 32 MiB per hash, so four parallel hashes fit the pod memory limit), 64-byte key,
  16-byte salt, encoded `scrypt$N$r$p$salt$hash`. Each hash stores its own parameters, so hashes made with
  other settings (for example the older `N=2^17, r=8, p=1`) still verify and are re-hashed with the current
  settings on the next successful sign-in.
- 12–128 characters, no composition rules (NIST SP 800-63B).
- Unknown users still cost one scrypt derivation (`verifyDummy`) to prevent user enumeration by timing.

## Brute-force protection

`RedisLoginThrottler`: 5 failed attempts per identifier per 15 minutes → `429` with `Retry-After`.
Successful login resets the counter. Shared across instances through Redis.

## Threat model (summary)

| Threat | Control |
|---|---|
| Credential stuffing / brute force | Per-identifier throttling, generic error messages, dummy hashing |
| Stolen refresh token | Rotation + family revocation on reuse, hashed at rest, revocable sessions |
| Stolen access token | Short TTL; sessions revoked on suspend; HTTPS only |
| Forged tokens | ES256 with private key only in auth; `iss`/`aud`/`typ` checks |
| Privilege escalation | Roles in token come from auth credentials; `@Roles()` on admin routes |
| Forged events | Kafka is internal only (no public listener) and only our services produce; consumers and projections are idempotent. Payloads are not re-validated (follow-up: schema checks if third parties ever publish) |
| Secrets in logs/events | No plaintext passwords/tokens in events or logs; `MemberAccountCreated` carries the scrypt hash (ADR 0003) |

## Not included (follow-ups)

Email verification, password reset, MFA/WebAuthn, OAuth/OIDC providers, device management UI.
