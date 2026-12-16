# Plan — Exodus boilerplate: AI-agent setup, docs, SOLID/DRY clean-up, auth + account services

- **Date:** 2026-12-16
- **Branch:** `feat/boilerplate-auth-account-agents`
- **Status:** Implemented — see [handover note](../handover/2026-12-16-boilerplate-foundation.md)

> **Changes made while implementing (supersede the text below where they differ):**
> 1. Auth reacts to account status through the `AccountStatusChanged` **integration event** (async mode),
>    not a projection over account's event store — services don't read each other's stores.
> 2. MongoDB and PostgreSQL are **separate packages** (`@exodus/mongodb-repository`,
>    `@exodus/postgresql-repository`) over a driver-free `@exodus/repository`, and separate
>    `repositories/mongodb/` + `repositories/postgresql/` folders per feature.
> 3. No `DATABASE_DRIVER` flag: MongoDB is wired in code; the PostgreSQL providers sit commented beside it.
>    PostgreSQL tests are `describe.skip` with the fixture commented out.
> 4. Migrations follow the Opexa timestamp convention in `apps/migration` (tracked in the database).

## 1. What exists today (audit)

| Area | Finding | Impact |
|---|---|---|
| Layout | Apps live at the repo root (`agent/`, `auth/`), not under `apps/`. | Harder to navigate; Nx convention is `apps/` + `packages/`. |
| `agent` app | Is really an **account** service: event-sourced `Account` aggregate (Arque), Mongo read model, a projection, async-event consumer, Postgres experiment. | Name doesn't match purpose. |
| `auth` app | Half-renamed copy of `agent` (`@genesis/auth`, `cwd: genesis`, LLM "run" DTOs). No authentication logic. | Dead weight; confusing. |
| Passwords | Stored **in plain text** in the account events and in the Mongo read model; `password` is part of `MemberAccountCreatedEvent`. | Critical: event streams are immutable and fan out to every consumer. |
| DRY | Mongoose options, Arque options, Redis/Redlock providers and Kafka broker parsing are copy-pasted across `AppModule`, `AsyncModule` and the projection module; `agent` and `auth` duplicate whole files. | Every change must be made 3–4 times. |
| SRP / clean code | `console.log` debugging left in services and handlers; controllers inject Redis/Redlock/Joser they don't use; dead imports; commented-out blocks. | Noise; hidden dependencies. |
| Repository API | `find()` returns `T`, `T[]` or `null` depending on how many rows match. | Callers must guess the shape (Liskov/ISP smell); bugs when 1 row matches a "list" query. |
| Package names | Mixed `@genesis/*`, `@llm/*`, `@highoutputventures/opexa-*`, `nestjs-config-module`; two packages both named `@genesis/object-id`. | Name collisions; unclear ownership. |
| tsconfig paths | 9 aliases point to packages that don't exist (`circuit-breaker`, `decorators`, `filters`, `interceptors`, `rate-limiter`, `redis`, `postgres`, `utils`, …). | Broken imports compile until used. |
| Domain leaks | `async-event-module` (a generic package) defines `MemberAccountCreatedAsyncEvent` and an LLM `StartRunCreatedAsyncEvent`. | Generic package depends on app domain. |
| Secrets in git | `.env.postgres` (local dev only) is committed. | Fine for local docker, but must be documented as dev-only. |
| Docs / agents | Default Nx README only; no `docs/`, no `AGENTS.md`/`CLAUDE.md`, no skills. | Hard to hand over; AI agents start blind. |
| Tooling | Lockfile out of date with `package.json`; build tools listed under `dependencies`. | `pnpm install --frozen-lockfile` fails in CI. |

## 2. Target architecture

```mermaid
flowchart LR
    Client(["Client / frontend"])

    subgraph AuthSvc["apps/auth"]
        AuthAPI["REST /auth/*<br/>register, login, refresh, logout, me"]
        Cred[("credentials<br/>scrypt hashes")]
        Sess[("sessions<br/>refresh-token families")]
        JWKS["GET /.well-known/jwks.json"]
        AuthProj["projection: account status<br/>-> credential status, revoke sessions"]
    end

    subgraph AccountSvc["apps/account"]
        AccAPI["REST /accounts/*<br/>me, profile, admin status"]
        Internal["POST /internal/accounts<br/>(service API key)"]
        Agg["Account aggregate<br/>(Arque, event-sourced)"]
        RM[("accounts read model")]
        AccProj["projection: account events<br/>-> read model"]
        Async["async mode: AccountCreated<br/>example consumer"]
    end

    subgraph Infra["Infrastructure (docker compose)"]
        Mongo[("MongoDB<br/>event store + read models")]
        Kafka[["Redpanda (Kafka API)"]]
        Redis[("Redis<br/>locks, idempotency,<br/>login throttling")]
    end

    Client -->|"register / login"| AuthAPI
    AuthAPI --> Cred & Sess
    AuthAPI -->|"create account (id, email, username)<br/>idempotent on id"| Internal
    Internal --> Agg -->|"events (no secrets)"| Mongo
    Mongo -.->|stream| Kafka
    Kafka --> AccProj --> RM
    Kafka --> AuthProj --> Cred
    Client -->|"Bearer access token"| AccAPI
    AccAPI -->|"verify via JWKS<br/>@exodus/auth-guard"| JWKS
    AccAPI --> RM
    AuthAPI --> Redis
```

### Key decisions (each becomes an ADR in `docs/adr/`)

1. **Nx monorepo with `apps/` + `packages/`**; each app is one image started in `--mode app | async | projection`.
2. **Account is event-sourced** (Arque); the read model is built by a projection.
3. **Auth owns credentials and sessions; account owns profile and lifecycle.** Passwords never enter an event stream.
4. **Asymmetric JWT (ES256) with a JWKS endpoint** — only auth can sign; every service can verify. Access tokens are short-lived and typed (`typ: access`); refresh tokens rotate with reuse detection.
5. **Shared infrastructure wiring in one package** (`@exodus/nestjs-infra`) so apps declare *what* they need, not *how* to build it (DRY, DIP).
6. **AI-agent configuration is part of the repo**: `AGENTS.md` (all agents), `CLAUDE.md`, `.claude/skills/*`, `.claude/agents/*`, and external skills managed by `skills.sh` with a committed `skills-lock.json`.

## 3. Registration and login flows

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant A as auth
    participant C as credentials (Mongo)
    participant AC as account /internal/accounts
    participant ES as event store + Kafka
    participant P as account projection

    U->>A: POST /auth/register {email, username, password}
    A->>C: email / username free?
    A->>A: id = ObjectId.generate(), hash = scrypt(password)
    A->>C: insert credential {id, email, username, hash, status: PENDING}
    A->>AC: POST /internal/accounts {id, email, username} (x-internal-api-key, retry + timeout)
    AC->>ES: CreateMemberAccount -> MemberAccountCreated (no password)
    AC-->>A: 201 {id}
    A->>C: status ACTIVE
    A-->>U: 201 {accessToken, refreshToken}
    ES-->>P: MemberAccountCreated -> accounts read model

    U->>A: POST /auth/login {identifier, password}
    A->>A: throttle (Redis) per identifier + IP
    A->>C: find credential, verify scrypt (timing-safe)
    A->>A: new session family, sign access (15 min) + refresh (7 d, rotating)
    A-->>U: {accessToken, refreshToken}
```

## 4. Work breakdown

| # | Work item | Principle |
|---|---|---|
| 1 | Move `agent/` → `apps/account/`; delete the stale `auth/` copy and its LLM DTOs; remove LLM types from `async-event-module`. | Boilerplate, SRP |
| 2 | Rename every package to `@exodus/*`; remove dead tsconfig aliases; fix the duplicate package name. | Consistency |
| 3 | New `@exodus/nestjs-infra`: Mongoose options factory, Arque options factory, Redis + Redlock module, Kafka broker parsing, service-mode bootstrap runner, health file. | DRY, DIP |
| 4 | Repository: add `findOne`, `findMany`, `findById` with exact return types; keep `find()` as deprecated. | LSP, ISP |
| 5 | Account service: aggregate without passwords; commands Create / UpdateProfile / ChangeStatus; projection; REST + internal API; DTO validation; global `ValidationPipe`. | SRP, OCP |
| 6 | New `@exodus/auth-guard` package: JWKS-verifying guard + `@CurrentUser()` + `@Roles()`. | DRY |
| 7 | Auth service: register, login, refresh (rotation + reuse detection), logout, me, JWKS; scrypt hashing; Redis login throttling; account HTTP client with timeout + retry; projection reacting to account status. | Security by design |
| 8 | Unit tests for aggregates, hashing, tokens, auth service (in-memory fakes). | Testability |
| 9 | `docs/`: overview (arc42-lite + C4), ADRs, guides (getting started, coding standards, adding a service/feature, testing), runbooks, API reference, handover process. | Handover |
| 10 | AI agents: `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`, project skills, subagents; install external skills with `npx skills` and commit `skills-lock.json`. | Handover |
| 11 | Fix lockfile; move build tools to `devDependencies`; root scripts (`build`, `test`, `lint`, `infra:up`). | CI hygiene |

## 5. Out of scope (follow-ups)

- Outbox / CDC for Arque (dual-write between event store and Kafka) — documented in ADR 0002 as a known limitation.
- Email verification, password reset, MFA, OAuth providers.
- Kubernetes / Helm manifests.
