# 009 — Platform upgrade: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

Upgrade families in dependency order (an arrow means "upgrade after"). Dashed boxes are pinned.

```mermaid
flowchart LR
    N["Node 24 + pnpm 10"] --> T["TypeScript 6, SWC, Nx 24,<br/>Prettier, oxlint"]
    T --> J["Jest 30 / Vitest<br/>(ESM transforms)"]
    J --> NE["NestJS 12 (ESM-only)"]
    J --> E["ESM-only libs:<br/>jose 6, p-queue 10, commander 15"]
    NE --> D["Data clients:<br/>ioredis 6, BullMQ 6, kafkajs,<br/>mongodb-memory-server 12"]
    D --> MG["Mongoose 8 / driver 6"]:::pinned
    D --> OH["ohash 1.x (Kafka partition hash)"]:::pinned
    classDef pinned stroke-dasharray: 5 5
```

## Flows

```mermaid
sequenceDiagram
    participant D as Developer
    participant P as pnpm
    participant V as Checks
    loop each upgrade family
        D->>P: pnpm up --latest {family packages}
        D->>D: fix compile errors and deprecations
        D->>V: pnpm typecheck, pnpm lint, pnpm test, pnpm test:web
        D->>V: nx build + boot dist/{svc}/main.js, GET /health
        V-->>D: green → next family / red → fix, or pin with a reason
    end
```

## Contracts

| Command | Proves |
|---|---|
| `pnpm typecheck` | `tsconfig.check.json` and `apps/web/tsconfig.json` compile |
| `pnpm lint` | oxlint over `apps` and `packages` |
| `TEST_RETRIES=0 pnpm test` | Jest: unit, contract, integration, migrations |
| `pnpm test:web` | Vitest web tests |
| `pnpm nx run-many -t build -p @exodus/auth @exodus/account @exodus/report @exodus/web` | Bundles build |

Adding an ESM-only dependency: append its scope or name to `ESM_ONLY_PACKAGES` in `jest.config.js`.

## UI

None: no user interface.

## Data model

None.
