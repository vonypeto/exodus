# Architecture overview

arc42-lite. Diagrams use Mermaid (C4 levels 1–3).

## 1. Goals and constraints

| Goal | How |
|---|---|
| Reusable microservice boilerplate | Shared `@exodus/*` packages; each app only declares *what* it needs |
| Swappable persistence | `Repository<T>` contract with MongoDB (active) and PostgreSQL implementations |
| Auditability | Account changes are event-sourced (immutable event log) |
| Secure by default | Hashed credentials, ES256 tokens + JWKS, refresh rotation, no plaintext secrets in events |
| Scale reads/writes independently | One image per service, started in `app`, `asyncevent` or `projection` mode |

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
        AuthProj["auth · projection mode<br/>account events -> credentials"]
    end

    subgraph account["apps/account"]
        AccApp["account · app mode<br/>REST /accounts/* (register, admin create)"]
        AccProj["account · projection mode<br/>broker + events -> read model"]
        AccAsync["account · asyncevent mode<br/>AccountCreated side effects"]
    end

    Mongo[("MongoDB<br/>auth db · account db · event store")]
    Kafka[["Redpanda<br/>exodus.main · projection streams · async-event-*"]]
    Redis[("Redis<br/>throttling · locks · delayed events")]

    Client -->|"HTTPS (login)"| AuthApp
    Client -->|"HTTPS (register, Bearer)"| AccApp
    AccApp -.->|"verify JWT via JWKS"| AuthApp
    AuthApp --> Mongo
    AuthApp --> Redis
    AccApp -->|"events (Arque)"| Mongo
    AccApp -->|"stream + AccountCreated"| Kafka
    Kafka --> AccProj --> Mongo
    Kafka --> AccAsync
    Kafka --> AuthProj --> Mongo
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
    X["Ports<br/>(LoginThrottler, PasswordHasher)"]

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
Services never call each other over HTTP. Which mechanism to use (ADR 0009):

| Need | Mechanism |
|---|---|
| Create or change state | Command on an aggregate |
| State another service must own | Projection of the owner's domain events (auth credentials) |
| Side effects after the fact | Async event (welcome email, CRM, analytics) |

## 5. Runtime views

### Registration (account aggregate, credentials by projection)

`POST /accounts` (Admin, optional `roles`) runs the same `registerMember` command.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant AC as account app
    participant ES as event store + stream
    participant P as account projection (+ broker)
    participant AP as auth projection
    participant K as Kafka async-event-account
    participant AA as account asyncevent

    U->>AC: POST /accounts/register {email, username, password}
    AC->>AC: email/username free in read model? (else 409 IDENTITY_TAKEN)
    AC->>ES: CreateMemberAccount -> MemberAccountCreated {email, username, roles, passwordHash}
    AC->>K: AccountCreated (failure logged, not returned)
    AC-->>U: 201 account
    ES-->>P: build accounts read model (hash not stored)
    P-->>AP: broker routes MemberAccountCreated to the auth stream
    AP->>AP: createCredential (idempotent on id)
    K->>AA: welcome flow (deduplicated)
```

Until auth's projection has run, `POST /auth/login` returns `401` for a moment; clients retry.

### Account suspended → sign-in blocked

```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant AC as account app
    participant ES as event store + stream
    participant AP as auth projection
    participant DB as auth db

    Admin->>AC: PATCH /accounts/:id/status {SUSPENDED}
    AC->>ES: aggregate: MemberAccountStatusChanged
    ES-->>AP: routed by account's broker
    AP->>DB: credential DISABLED, revoke all sessions
```

## 6. Deployment view

One Docker image per service, built from the root `Dockerfile` (`--target service --build-arg APP=<service>`;
`--target migration` for migrations) and deployed as several workloads with different args. Helm charts:
`apps/{auth,account,migration}/helm`, sharing the library chart `deploy/helm/exodus-lib`; a throw-away test
cluster setup is in `deploy/k8s/test/` (`deploy.sh`), and `tools/e2e/smoke.sh` checks a running stack.

| Workload | Command | Scale |
|---|---|---|
| `auth` | `--mode app` | horizontally (stateless) |
| `auth-projection` | `--mode projection --projections account` | ≤ partitions of its stream |
| `account` | `--mode app` | horizontally |
| `account-projection` | `--mode projection --projections account` | ≤ partitions of its stream |
| `account-asyncevent` | `--mode asyncevent` | ≤ partitions of `async-event-account` |
| `migration` | `up --driver mongo` (migration image) | one-off job per deploy, before the services |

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
| Credentials are created asynchronously after register | Login may `401` briefly; the auth projection is idempotent on id |
| Uniqueness checked against the read model | Concurrent duplicates possible; upgrade: reservation collection (ADR 0009) |
| Password hash in the immutable event store | Hash only, internal Kafka, only auth reads it (ADR 0003) |
