# Handover — Boilerplate foundation (2026-12-16)

- **Branch:** `feat/boilerplate-auth-account-agents` · **Author:** Claude Code (with Von) · **Status:** ready for review

## Summary

Turned the half-finished `agent`/`auth` code into a clean boilerplate: an event-sourced **account** service,
a new secure **auth** service, separate **MongoDB** (active) and **PostgreSQL** repository components behind one
contract, an Opexa-style **migration** app, shared infrastructure packages (DRY), tests, full `docs/`, and
AI-agent configuration with project skills plus skills.sh-managed external skills.

## What changed

| Area | Change | Paths |
|---|---|---|
| Layout | `agent/` → `apps/account`; stale `auth/` copy (LLM DTOs) removed; `.bak`/dead files removed | `apps/` |
| Security | Passwords removed from account events/read model; scrypt hashes in auth only | `packages/common`, `apps/auth` |
| Repositories | Driver-free contract + in-memory; MongoDB and PostgreSQL in separate packages; contract tests | `packages/repository`, `packages/mongodb-repository`, `packages/postgresql-repository` |
| Infra (DRY) | Bootstrap/modes, Redis+Redlock, Arque & async-event options, HTTP conventions, `@Idempotent`, health | `packages/nestjs-infra` |
| Auth guard | Global ES256 JWT guard via JWKS, `@Public/@Roles/@CurrentUser`, internal API key guard | `packages/auth-guard` |
| Account | Aggregate (create/profile/status), projection, publisher interface, REST + internal API | `apps/account` |
| Auth | Register saga, login + throttling, refresh rotation with reuse detection, logout, me, JWKS, status consumer | `apps/auth` |
| Migrations | `<unix-ts>-<name>.ts` for mongo/postgres, DB-tracked, locked, `create/up/down/status` | `apps/migration` |
| Build/test | Shared Rollup factory (aliases, decorator metadata, interop), root Jest (SWC), typecheck config | `tools/rollup`, `jest.config.js`, `tsconfig.check.json` |
| Packages | Renamed to `@exodus/*`; 9 dead tsconfig aliases removed; LLM SDK deps removed | `package.json`, `tsconfig.base.json` |
| Local stack | Redpanda internal/external listeners fixed; account/auth services in compose (`--profile services`) | `docker-compose.yml`, `.env.sample` |
| Docs | arc42/C4 architecture, 6 ADRs, guides, runbooks, API reference, handover | `docs/` |
| Agents | `AGENTS.md`, `CLAUDE.md`, settings, 6 project skills, 2 sub-agents, skills.sh lock | `.claude/`, `skills-lock.json` |

## How to verify

```bash
pnpm install && pnpm typecheck && pnpm test && pnpm lint
pnpm nx build @exodus/auth && pnpm nx build @exodus/account
```

Results at handover (Node 22.21, WSL Ubuntu):

- typecheck **0 errors** · oxlint **0 warnings/errors**
- tests **69 passed**, 13 skipped (PostgreSQL suites — fixture commented by design; Kafka infra test — needs
  Docker), 15/19 suites
- both bundles build with decorator metadata; the **auth bundle was booted** against a real mongod and answered
  `/health` 200, JWKS 200 (ES256), `/auth/me` 401, invalid register 400
- the PostgreSQL implementation and migrations were verified once against PGlite (all 8 contract tests +
  credentials/sessions/accounts round-trip) before being left skipped

## Decisions

ADRs 0001–0006 in `docs/adr/` (monorepo + modes, Arque event sourcing, auth owns credentials, ES256 + JWKS,
repository pattern with separate Mongo/Postgres components, versioned agent configuration).

## Known issues and risks

- **Not run end-to-end with Kafka/Redis**: Docker isn't available in this WSL. The account service's DI was
  verified (all modules initialise) but it can't finish booting without Kafka. Run `pnpm infra:up` and the
  getting-started flow before merging.
- `docker-compose.yml` was not validated with `docker compose config` (no Docker CLI here).
- Arque dual write (event store → Kafka) remains; consumers are idempotent (ADR 0002 follow-up).
- Access tokens stay valid ≤ 15 min after logout/suspension (by design, ADR 0004).
- `strict` TypeScript is still off workspace-wide (legacy packages); new code is written null-safe.
- WSL disk (C:) had ~5.8 GB free during the session; WSL hung once mid-session.

## Next steps

1. `pnpm infra:up` → run the getting-started flow (register → `/accounts/me` → admin suspend → login blocked).
2. Add a CI workflow: `pnpm install --frozen-lockfile`, typecheck, lint, test, build, `pnpm skills:check`.
3. Outbox / change-stream publisher for Arque (ADR 0002).
4. Email verification and password reset in auth.
5. Turn on `strict` per package, starting with the new ones.

## Environment notes

- New env keys (see `.env.sample`): `AUTH_*`, `ACCOUNT_SERVICE_URL`, `INTERNAL_API_KEY`, `AUTH_JWKS_URL`,
  `MIGRATION_MONGODB_URI`, `MIGRATION_POSTGRES_URI`, `*_POSTGRES_URI`.
- Renamed: `AGENT_MONGODB_URI` → `ACCOUNT_MONGODB_URI`.
- Run `pnpm migrate -- --driver=mongo` on each environment (creates auth + account indexes).
- Set `AUTH_JWT_PRIVATE_KEY` in shared environments; dev uses an ephemeral key.
