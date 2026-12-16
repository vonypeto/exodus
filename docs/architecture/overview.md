# Architecture overview

arc42-lite. Diagrams use Mermaid (C4 levels 1–3).

## 1. Goals and constraints

| Goal | How |
|---|---|
| Reusable microservice boilerplate | Shared `@exodus/*` packages; each app only declares *what* it needs |
| Swappable persistence | `Repository<T>` contract with MongoDB (active) and PostgreSQL implementations |
| Auditability | Account changes are event-sourced (immutable event log) |
| Secure by default | Hashed credentials, ES256 tokens + JWKS, refresh rotation, no secrets in events |
| Scale reads/writes independently | One image per service, started in `app`, `async` or `projection` mode |

Constraints: Node ≥ 24 (LTS), TypeScript, NestJS 11, Nx + pnpm, Kafka-compatible broker (Redpanda), Redis.

## 2. System context (C4 L1)

```mermaid
flowchart LR
    User(["End user / client app"])
    Admin(["Admin"])
    Exodus["Exodus platform<br/>(auth + account services)"]
    Infra[("MongoDB · PostgreSQL · Redpanda · Redis")]
    User -->|"register, login, profile"| Exodus
    Admin -->|"list / suspend accounts"| Exodus
    Exodus --> Infra
```

## 3. Containers (C4 L2)

```mermaid
flowchart TB
    Client(["Client"])

    subgraph auth["apps/auth"]
        AuthApp["auth · app mode<br/>REST /auth/*, /.well-known/jwks.json"]
        AuthAsync["auth · async mode<br/>AccountStatusChanged consumer"]
    end

    subgraph account["apps/account"]
        AccApp["account · app mode<br/>REST /accounts/*, /internal/accounts"]
        AccProj["account · projection mode<br/>events -> read model"]
        AccAsync["account · async mode<br/>AccountCreated consumer"]
    end

    Mongo[("MongoDB<br/>auth db · account db · event store")]
    Kafka[["Redpanda<br/>exodus.main · async-event-*"]]
    Redis[("Redis<br/>throttling · locks · delayed events")]

    Client -->|HTTPS| AuthApp
    Client -->|"HTTPS + Bearer"| AccApp
    AuthApp -->|"POST /internal/accounts<br/>x-internal-api-key"| AccApp
    AccApp -.->|"verify JWT via JWKS"| AuthApp
    AuthApp --> Mongo
    AuthApp --> Redis
    AccApp -->|"events (Arque)"| Mongo
    AccApp -->|"stream + async events"| Kafka
    Kafka --> AccProj --> Mongo
    Kafka --> AccAsync
    Kafka --> AuthAsync --> Mongo
```

## 4. Building blocks (C4 L3 — inside a service)

```mermaid
flowchart TB
    subgraph Entry["Entry points (one per mode)"]
        C["Controllers (app)"]
        H["@AsyncEventHandler (async)"]
        P["Projection handlers (projection)"]
    end
    S["Feature service<br/>(use cases, domain errors)"]
    A["Aggregate<br/>(command + event handlers)"]
    R["Repository&lt;T&gt; (token)"]
    M["MongooseRepository"]
    D["DrizzleRepository"]
    X["Clients / publishers<br/>(AccountClient)"]

    C --> S
    H --> S
    P --> R
    S --> A
    S --> R
    S --> X
    R -. active .-> M
    R -. alternative .-> D
```

Rules: controllers are thin; services hold use cases and throw domain errors; filters map errors to HTTP;
all infrastructure is injected through Symbol tokens (`AccountTokens`, `AuthTokens`, `InfraTokens`).

## 5. Runtime views

### Registration (saga with compensation)

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant A as auth
    participant C as credentials
    participant AC as account /internal/accounts
    participant ES as event store + Kafka
    participant P as account projection

    U->>A: POST /auth/register
    A->>C: insert credential (PENDING, scrypt hash)
    A->>AC: create account {id, email, username} (retry + timeout)
    alt account service fails
        A->>C: delete credential (compensation)
        A-->>U: 503 (safe to retry)
    else ok
        AC->>ES: MemberAccountCreated (no secrets)
        A->>C: status ACTIVE
        A-->>U: 201 {accessToken, refreshToken}
        ES-->>P: build accounts read model
    end
```

### Account suspended → sign-in blocked

```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant AC as account app
    participant K as Kafka async-event-auth
    participant AA as auth async
    participant DB as auth db

    Admin->>AC: PATCH /accounts/:id/status {SUSPENDED}
    AC->>AC: aggregate: MemberAccountStatusChanged
    AC->>K: AccountStatusChanged (integration event)
    K->>AA: deliver (deduplicated)
    AA->>DB: credential DISABLED, revoke all sessions
```

## 6. Deployment view

One Docker image per service (`dist/<service>`), deployed as several workloads with different args:

| Workload | Command | Scale |
|---|---|---|
| `auth` | `--mode app` | horizontally (stateless) |
| `auth-asyncevent` | `--mode asyncevent` | ≤ partitions of `async-event-auth` |
| `account` | `--mode app` | horizontally |
| `account-projection` | `--mode projection --projections account` | ≤ partitions of its stream |
| `account-asyncevent` | `--mode asyncevent` | ≤ partitions |
| `migration` | `node -r @swc-node/register apps/migration/src/main.ts up` | one-off job per deploy |

## 7. Cross-cutting concepts

- **Configuration**: `ConfigService` (`@exodus/config`), env keys documented in `.env.sample`.
- **Errors**: domain errors → per-service exception filter; `DuplicateKeyError` → 409 globally.
- **Validation**: global `ValidationPipe` (whitelist, forbid unknown, transform).
- **Serialization**: `ObjectId` → base58 string in responses (`ObjectIdSerializerInterceptor`).
- **Health**: `GET /health` + `./health` file for container probes.

## 8. Risks and technical debt

| Risk | Mitigation / follow-up |
|---|---|
| Arque dual write (event store → Kafka) can drop a publish | Idempotent consumers; follow-up: outbox / change streams (ADR 0002) |
| Access tokens valid until expiry after logout | 15-min TTL; refresh revoked immediately (ADR 0004) |
| Redis is a single node locally | Use a managed/replicated Redis in production |
| Internal API key is a shared secret | Restrict `/internal/*` with network policies; rotate (runbook) |
