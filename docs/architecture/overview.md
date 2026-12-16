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

Constraints: Node ≥ 24 (LTS), TypeScript, NestJS 12, Nx + pnpm, Kafka-compatible broker (Redpanda), Redis.

## 2. System context (C4 L1)

```mermaid
flowchart LR
    User(["End user / client app"])
    Admin(["Admin (backoffice)"])
    Exodus["Exodus platform<br/>(web app + auth, account, report services)"]
    Infra[("MongoDB · PostgreSQL · Redpanda · Redis")]
    User -->|"register, login, profile"| Exodus
    Admin -->|"manage accounts, reports, audit log"| Exodus
    Exodus --> Infra
```

## 3. Containers (C4 L2)

```mermaid
flowchart TB
    Browser(["Browser"])
    Web["apps/web · nginx<br/>SPA, /config.json, /api/* forwarding"]

    subgraph auth["apps/auth"]
        AuthApp["auth · app mode<br/>REST /auth/*, /.well-known/jwks.json"]
        AuthProj["auth · projection mode<br/>account events -> credentials"]
    end

    subgraph account["apps/account"]
        AccApp["account · app mode<br/>REST /accounts/* (register, admin CRUD)"]
        AccProj["account · projection mode<br/>broker + events -> read model"]
        AccAsync["account · asyncevent mode<br/>AccountCreated side effects"]
    end

    subgraph report["apps/report"]
        RepApp["report · app mode<br/>REST /reports/* (admin)"]
        RepProj["report · projection mode<br/>account events -> report_accounts"]
        RepAsync["report · asyncevent mode<br/>AuditLogged -> audit_logs"]
    end

    Mongo[("MongoDB<br/>auth · account · report dbs · event store")]
    Kafka[["Redpanda<br/>exodus.main · projection streams · async-event-*"]]
    Redis[("Redis<br/>throttling · locks · delayed events")]

    Browser -->|"HTTPS"| Web
    Web -->|"/api/auth"| AuthApp
    Web -->|"/api/account (Bearer)"| AccApp
    Web -->|"/api/report (Bearer)"| RepApp
    AccApp -.->|"verify JWT via JWKS"| AuthApp
    RepApp -.->|"verify JWT via JWKS"| AuthApp
    AuthApp --> Mongo
    AuthApp --> Redis
    AccApp -->|"events (Arque)"| Mongo
    AccApp -->|"stream + AccountCreated + AuditLogged"| Kafka
    Kafka --> AccProj --> Mongo
    Kafka --> AccAsync
    Kafka --> AuthProj --> Mongo
    Kafka --> RepProj --> Mongo
    Kafka --> RepAsync --> Mongo
    RepApp --> Mongo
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
    R["Repository of T (token)"]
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
| State another service must own | Projection of the owner's domain events (auth credentials, report read model) |
| Side effects after the fact | Async event (welcome email, CRM, analytics, audit log: ADR 0010) |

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
    participant KR as Kafka async-event-report
    participant RA as report asyncevent

    U->>AC: POST /accounts/register {email, username, password}
    AC->>AC: insert email and username keys in reservations (unique index, else 409 IDENTITY_TAKEN)
    AC->>ES: CreateMemberAccount → MemberAccountCreated {email, username, roles, passwordHash}
    AC-)K: AccountCreated (failure logged, not returned)
    AC-)KR: AuditLogged account.created (failure logged, not returned)
    AC-->>U: 201 account
    ES-->>P: build accounts read model (hash not stored)
    P-->>AP: broker routes MemberAccountCreated to the auth stream
    AP->>AP: createCredential (idempotent on id)
    K->>AA: welcome flow (deduplicated)
    KR->>RA: store in audit_logs (idempotent on event id)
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

`DELETE /accounts/:id` is the same flow with status `DELETED` (soft delete).

### Backoffice change → audit log and report (ADR 0010)

```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant W as web (nginx)
    participant AC as account app
    participant ES as event store + stream
    participant RP as report projection
    participant K as Kafka async-event-report
    participant RA as report asyncevent
    participant R as report app

    Admin->>W: PATCH /api/account/accounts/:id/status
    W->>AC: PATCH /accounts/:id/status (Bearer)
    AC->>ES: MemberAccountStatusChanged
    AC->>K: AuditLogged {actor, action, target, changes} (failure logged, not returned)
    AC-->>Admin: 200 account
    ES-->>RP: routed by account's broker: update report_accounts
    K->>RA: store in audit_logs (idempotent on event id)
    Admin->>W: GET /api/report/reports/audit
    W->>R: GET /reports/audit
    R-->>Admin: newest entries first
```

## 6. Deployment view

One Docker image per service, built from the root `Dockerfile` (`--target service --build-arg APP=<service>`;
`--target migration` for migrations, `--target web` for the nginx web image) and deployed as several workloads
with different args. Helm charts: `apps/{auth,account,report,web,migration}/helm`, sharing the library chart
`deploy/helm/exodus-lib`; a throw-away test cluster setup is in `deploy/k8s/test/` (`deploy.sh`), and
`tools/e2e/smoke.sh` checks a running stack.

| Workload | Command | Scale |
|---|---|---|
| `auth` | `--mode app` | horizontally (stateless) |
| `auth-projection` | `--mode projection --projections account` | ≤ partitions of its stream |
| `account` | `--mode app` | horizontally |
| `account-projection` | `--mode projection --projections account` | ≤ partitions of its stream |
| `account-asyncevent` | `--mode asyncevent` | ≤ partitions of `async-event-account` |
| `report` | `--mode app` | horizontally |
| `report-projection` | `--mode projection --projections account` | ≤ partitions of its stream |
| `report-asyncevent` | `--mode asyncevent` | ≤ partitions of `async-event-report` |
| `web` | nginx (static files, `/api/*` forwarding) | horizontally |
| `migration` | `up --driver mongo` (migration image) | one-off job per deploy, before the services |

## 7. Cross-cutting concepts

- **Configuration**: `ConfigService` (`@exodus/config`), env keys documented in `.env.sample`.
- **Errors**: one global `AllExceptionsFilter`: domain errors → `{ error: { code, message } }` with their
  status; `DuplicateKeyError` → 409; validation and guard errors keep Nest's body.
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
| Email and username uniqueness | A uniquely indexed `reservations` collection claimed before the command (ADR 0009 update); after a delete: [001 spec](../planning/features/001-member-registration/spec.md) FR-4 |
| Password hash in the immutable event store | Hash only, internal Kafka, only auth reads it (ADR 0003) |
| Audit log is best-effort (a failed `AuditLogged` dispatch is only logged) | Follow-up if audits must be complete: transactional outbox (ADR 0010) |
| Web tokens in `sessionStorage` are readable by any XSS | Upgrade: backend-for-frontend with an `httpOnly` refresh cookie ([frontend.md](../guides/frontend.md)) |
