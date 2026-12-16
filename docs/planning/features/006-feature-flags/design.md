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

## UI

No new screens. Flags only show or hide the header links and the two backoffice pages (all routes:
[navigation map](../../../ui/design-system.md#navigation-map)).

**Screens**

| Screen | Route | Who sees it | Purpose |
|---|---|---|---|
| Header links "Backoffice", "Reports" | every page | admin, with the page's flag on | Open a backoffice page |
| Accounts | `/backoffice/accounts` | admin, `admin-accounts` on | Layout: [004](../004-backoffice-account-management/design.md#ui) |
| Reports | `/backoffice/reports` | admin, `admin-reports` on | Layout: [005](../005-reports-and-audit-log/design.md#ui) |

**Screen flow**

```mermaid
flowchart LR
    H["Home, /"] -->|"admin"| B["Accounts, /backoffice/accounts"]
    B -->|"admin-accounts off"| A["Account, /account"]
    R["Reports, /backoffice/reports"] -->|"admin-reports off"| A
```

**Wireframes:** the header for an admin; members always see the last one

```text
Both flags on:
┌──────────────────────────────────────────────────────────┐
│ Exodus  Account  Backoffice  Reports        [ Sign out ] │
└──────────────────────────────────────────────────────────┘
admin-accounts off, admin-reports on:
┌──────────────────────────────────────────────────────────┐
│ Exodus  Account  Reports                    [ Sign out ] │
└──────────────────────────────────────────────────────────┘
Both flags off:
┌──────────────────────────────────────────────────────────┐
│ Exodus  Account                             [ Sign out ] │
└──────────────────────────────────────────────────────────┘
```

**States:**

- **Loading:** the app shows nothing until `/config.json` has been read.
- **Flag on:** the link shows and the page opens ([004](../004-backoffice-account-management/design.md#ui),
  [005](../005-reports-and-audit-log/design.md#ui)).
- **Flag off:** the link is gone and opening the page sends an admin to `/account`. With `admin-accounts`
  off, an admin who signs in lands on `/account`.
- **Error:** if `/config.json` cannot be fetched or answers with an error status, every flag is off, with no
  message. If it is not valid JSON, `loadConfig()` throws during startup and the app stays blank
  ([plan](plan.md#risks-and-follow-ups)).
- **No access:** members never see the links; flags do not change that.

**Accessibility:** follows the [design-system defaults](../../../ui/design-system.md#accessibility). A hidden
link is removed, not disabled, so the keyboard path skips it.

## Data model

None.
