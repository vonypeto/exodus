# 010 — Deployment and environments: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

One real environment (development, staging or production). Infrastructure is standalone; the charts only
receive URIs through the Secret named by `existingSecret`.

```mermaid
flowchart LR
    U["Browser"] -->|HTTPS, optional Ingress| W["web chart<br/>nginx: SPA + /api/auth, /api/account, /api/report"]
    subgraph K["Kubernetes cluster (kube context exodus-{env})"]
        W --> A["auth chart<br/>app · projection"]
        W --> AC["account chart<br/>app · projection · asyncevent"]
        W --> R["report chart<br/>app · projection · asyncevent"]
        MJ["migration chart<br/>Job migration-{revision}"]
        S[/"Secrets: {chart}-secrets<br/>(manual or ExternalSecret)"/]
    end
    A & AC & R & MJ -.-> S
    subgraph INF["Standalone infrastructure (managed or separately operated)"]
        DB[("MongoDB / PostgreSQL")]
        KF{{"Kafka / Redpanda"}}
        RD[("Redis")]
    end
    A & AC & R --> DB
    A & AC & R --> KF
    A & AC & R --> RD
    MJ --> DB
```

Laptop: the same images in Docker Compose with infrastructure containers. Test cluster: the same charts with
`deploy/k8s/test/values-test.yaml` and in-cluster test infrastructure (`infra.yaml`, emptyDir).

## Flows

**Release to staging and production** (steps after the version preview are commented out today)

```mermaid
sequenceDiagram
    participant O as Operator
    participant RL as release.yaml
    participant D as deploy.yaml
    participant REG as Image registry
    participant K as Cluster (exodus-{env})
    O->>RL: Run workflow (bump: patch)
    RL->>RL: npm version → 0.1.1, commit, tag v0.1.1, GitHub Release
    RL->>D: environment=staging, version=0.1.1, ref=v0.1.1
    D->>REG: build + push exodus-{app}:0.1.1, exodus-migration:0.1.1
    D->>K: nx deploy:helm --configuration=staging (migration Job first, then services)
    K-->>D: rollout ready (--atomic --wait)
    D->>D: smoke.sh (not in production)
    RL->>D: environment=production (after approval on the production environment)
```

**Local stack**

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant C as Docker Compose
    Dev->>C: pnpm docker:up (--profile services --build --wait)
    C->>C: start MongoDB, Redis, Redpanda x3 (healthy)
    C->>C: migration: up --driver mongo (completes)
    C->>C: auth, account, report workloads (healthy), then web
    C-->>Dev: ready on 127.0.0.1:3000–3003
    Dev->>C: pnpm test:e2e (smoke.sh)
```

## Contracts

**Commands**

| Command | Does |
|---|---|
| `pnpm infra:up` / `infra:down` | Infrastructure only |
| `pnpm docker:up`, `docker:up:{auth,account,report}`, `docker:down` | Full stack or one service with its workloads |
| `pnpm test:e2e` | `tools/e2e/smoke.sh` against running services |
| `pnpm deploy:k8s:test [auth\|account\|report\|web]`, `--delete` | Test cluster deploy / removal |
| `APP_VERSION=… IMAGE_REGISTRY=… pnpm nx run @exodus/<svc>:deploy:helm --configuration=<env>` | Real deploy, migrations first |

**Workflow inputs** (all `workflow_dispatch` today)

| Workflow | Inputs | Version |
|---|---|---|
| `ci.yaml` | none | — |
| `main.yaml` | `services` | `<package version>-dev.<run>` → development |
| `release.yaml` | `bump` (patch/minor/major) or `version` | `X.Y.Z` → staging → production |
| `staging.yaml`, `prod.yaml` | `version`, `services` | an existing release |
| `deploy.yaml` (called) | `environment`, `version`, `ref`, `services` | — |

**Smoke test settings:** `AUTH_URL` (default `http://localhost:3002`), `ACCOUNT_URL` (`:3001`),
`REPORT_URL`, `WEB_URL`, `ADMIN_PASSWORD`, `ADMIN_USERNAME` (`admin`), `WAIT_SECONDS` (30).

**Local ports** (all on `127.0.0.1`, movable with the env var): web `WEB_PORT` 3000, account
`ACCOUNT_PORT` 3001, auth `AUTH_PORT` 3002, report `REPORT_PORT` 3003, MongoDB 27018, Redis 6380, Postgres
5433, Redpanda 9192–9194, Adminer 8080 (`tools` profile).

**Per-environment values:** `environment: development | staging | production`; the selected block is merged
over the defaults and wins over `-f`/`--set`. Keys per chart: [environments.md](../../../guides/environments.md).

## UI

None: no user interface.

## Data model

None.
