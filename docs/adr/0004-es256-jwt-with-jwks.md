# 0004 — Sign access tokens with ES256 and publish a JWKS; rotate refresh tokens

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

Several services must verify user tokens. A shared HMAC secret would let any service forge tokens.

## Decision

- Access tokens: ES256 JWT (`typ: at+jwt`, claim `typ: access`), 15-minute TTL, `iss`/`aud` checked.
- Only auth holds the private key; services verify through `GET /.well-known/jwks.json` (`@exodus/auth-guard`).
- Refresh tokens: opaque, hashed at rest, rotated on every use with family revocation on reuse.

## Alternatives considered

| Option | Why not |
|---|---|
| HS256 shared secret | Any verifier can sign; rotation requires redeploying every service |
| Opaque access tokens + introspection | A network call on every request |

## Consequences

- Positive: least privilege for verifiers; keys rotate via JWKS; stolen refresh tokens are detected.
- Negative: access tokens stay valid until expiry after logout (bounded by the 15-minute TTL).
