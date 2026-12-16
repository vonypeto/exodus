# 006 — Feature flags: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

```mermaid
flowchart LR
    ENV["FEATURE_FLAGS<br/>(Compose .env / Helm env)"] --> NG["nginx (web image)<br/>/config.json"]
    DEV["public/config.json<br/>(Vite dev)"] -.-> B
    NG --> B["browser: loadConfig()"]
    B --> CTX["router context<br/>config.featureFlags"]
    CTX --> NAV["header links<br/>__root.tsx"]
    CTX --> G["requireAdmin(context, flag)<br/>beforeLoad"]
    ENV -.-> SVC["services: featureEnabled(config, flag)<br/>(no caller yet)"]
```

## Flows

**Start and guard** (AC3–AC7)

```mermaid
sequenceDiagram
    participant U as Browser
    participant N as nginx
    participant R as Router
    U->>N: GET /config.json
    N-->>U: 200 {"featureFlags":"admin-accounts,admin-reports"} (no-store)
    Note over U: fetch fails or not 200: no flags
    U->>R: create router with config.featureFlags
    U->>R: navigate /backoffice/reports
    alt admin and "admin-reports" on
        R-->>U: reports page
    else flag off (or not an admin)
        R-->>U: redirect /account
    end
```

## Contracts

**`FEATURE_FLAGS`** (env var; only the web container reads it today, since no service calls `featureEnabled`)

```dotenv
FEATURE_FLAGS=admin-accounts,admin-reports
```

Comma separated, trimmed, exact names, kebab-case. Unset or empty: all off. Current flags:
`admin-accounts` (accounts page, [004](../004-backoffice-account-management/spec.md)), `admin-reports`
(reports page, [005](../005-reports-and-audit-log/spec.md)).

**`GET /config.json`** (web origin, public)

```http
GET /config.json
```

```json
200 OK
{ "featureFlags": "admin-accounts,admin-reports" }
```

Sent with the header `Cache-Control: no-store`. `featureFlags` is the raw string, not an array; the web app
splits it.

**`featureEnabled(config: ConfigService, flag: string): boolean`** (`@exodus/nestjs-infra`)

## Data model

None.
