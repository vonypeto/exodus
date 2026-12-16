# Exodus

A production-shaped **NestJS microservice boilerplate**: event-sourced account service, secure auth service,
interchangeable MongoDB/PostgreSQL repositories, Kafka async events, Redis, timestamped migrations — and
documentation plus AI-agent configuration so people and agents can pick it up quickly.

```mermaid
flowchart LR
    Client(["Client"]) -->|"login"| Auth["auth<br/>JWT ES256 + JWKS"]
    Client -->|"register, Bearer token"| Account["account<br/>event-sourced"]
    Account -.->|"verify via JWKS"| Auth
    Account -->|"domain events, AccountCreated"| Kafka[["Redpanda"]]
    Kafka --> Projection["account projection"]
    Kafka -->|"MemberAccountCreated, StatusChanged"| AuthProjection["auth projection<br/>credentials"]
    Auth & Account & Projection & AuthProjection --> DB[("MongoDB (active) / PostgreSQL")]
    Auth --> Redis[("Redis")]
```

## Quick start

```bash
nvm use 24 && corepack enable
pnpm install
pnpm typecheck && pnpm test          # no Docker needed
cp .env.sample .env
pnpm infra:up && pnpm migrate -- --driver=mongo
pnpm nx dev @exodus/auth             # :3002  (+ the auth projection, see the guide)
pnpm nx dev @exodus/account          # :3001  (+ dev:projection, dev:asyncevent)
```

Whole stack in containers: `docker compose --profile services up --build`, then `tools/e2e/smoke.sh`.

Full guide: [docs/guides/getting-started.md](docs/guides/getting-started.md).

## What's inside

| Path | Description |
|---|---|
| `apps/auth` | Login, refresh rotation with reuse detection, logout, JWKS, login throttling; credentials projected from account events |
| `apps/account` | Registration and admin create on the account aggregate (Arque), projection read model, admin status changes |
| `apps/migration` | `<unix-timestamp>-<name>.ts` migrations for MongoDB and PostgreSQL |
| `packages/repository` | Driver-free `Repository<T>` contract, in-memory implementation, contract tests |
| `packages/mongodb-repository` | MongoDB implementation (Mongoose) — **active** |
| `packages/postgresql-repository` | PostgreSQL implementation (Drizzle ORM) |
| `packages/nestjs-infra` | Service bootstrap (modes), Redis/Redlock, Arque & async-event options, HTTP conventions |
| `packages/auth-guard` | Global JWT guard, `@Public`, `@Roles`, `@CurrentUser` |
| `packages/password-hasher` | scrypt hashing (account hashes at registration, auth verifies at login) |
| `Dockerfile`, `apps/*/helm`, `deploy/` | One image per service (`--target service`/`migration`), Helm charts + library chart, k8s test setup |
| `packages/common` | Cross-service contracts: enums, event types, integration events |
| `packages/arque`, `packages/async-event-module` | Event sourcing; Kafka async events with Redis delays/dedup |

## Documentation

Start at [docs/README.md](docs/README.md): planning, architecture (C4 + Mermaid), ADRs, guides, runbooks and API
reference. Work-in-progress status lives in pull requests, not in `docs/`.

## Working with AI agents

[`AGENTS.md`](AGENTS.md) holds the rules every agent follows; [`CLAUDE.md`](CLAUDE.md) adds Claude Code
specifics. Project skills live in [`.claude/skills/`](.claude/skills), external skills are pinned with
[skills.sh](https://skills.sh) in `skills-lock.json` (`pnpm skills:install`). See
[docs/guides/ai-agents.md](docs/guides/ai-agents.md).

## Scripts

| Command | Does |
|---|---|
| `pnpm typecheck` | TypeScript across all apps and packages |
| `pnpm test` / `pnpm test:postgres` | Jest (MongoDB in-memory) / with PGlite enabled |
| `pnpm lint` · `pnpm format` | oxlint · Prettier |
| `pnpm build` | Rollup bundles in `dist/<service>` |
| `pnpm infra:up` · `pnpm infra:down` | Local Docker stack |
| `pnpm migrate` · `pnpm migrate:create` · `pnpm migrate:status` | Database migrations |
| `pnpm skills:install` · `pnpm skills:check` | Restore / verify pinned agent skills |

## License

MIT
