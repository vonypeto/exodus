# Getting started: develop, deploy and test locally

Run every command from the repository root. On Windows, use a WSL (Ubuntu) terminal; Docker
commands need Docker Desktop's WSL integration (Settings → Resources → WSL integration → Ubuntu).

## Prerequisites

- Node.js **≥ 24** (`nvm use` reads `.nvmrc`), pnpm **≥ 10** (`corepack enable`)
- Docker, for Kafka/Redis/MongoDB/PostgreSQL and the containers (unit and integration tests don't need it)

## 1. Install and configure (once)

```bash
nvm use && corepack enable && pnpm install
cp .env.sample .env        # every key is documented there; dev commands load it with --env-file
```

A key set to an empty or blank value (`KEY=`) counts as unset: a required key then stops the service at start
(`missing config: key=…`), and a number key that is not a valid number (token lifetimes, pool sizes and
`ASYNC_EVENT_CONCURRENCY` must be whole numbers above 0) stops it with `invalid config: key=…`. `REDIS_ENDPOINT`
is required wherever async events are used. Git ignores `.env` and every `.env.*` except `.env.sample` and
`.env.postgres`; Docker builds leave out every `.env*` except `.env.sample`; both leave out `*.pem` and `*.key`.
So local secrets and keys stay out of commits and images.

The auth service generates a temporary signing key when `AUTH_JWT_PRIVATE_KEY` is empty, so tokens die on
restart. To keep them, put a key in `.env`:

```bash
openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt
```

If you save it to a file first, name it `*.pem` or `*.key` so git ignores it.

## 2. Develop (hot reload)

```bash
pnpm infra:up              # Redpanda x3, Redis, MongoDB (replica set), PostgreSQL
pnpm migrate               # timestamped migrations (MongoDB; `-- --driver=postgres` for PostgreSQL)
```

Then the service modes, one terminal each or all at once:

| Command | Process |
|---|---|
| `pnpm nx dev @exodus/auth` | auth HTTP API, http://localhost:3002 |
| `pnpm nx dev:projection @exodus/auth` | auth's account projection (sign-in credentials) |
| `pnpm nx dev @exodus/account` | account HTTP API, http://localhost:3001 |
| `pnpm nx dev:projection @exodus/account` | account read model + the broker that routes events |
| `pnpm nx dev:asyncevent @exodus/account` | async-event side effects (welcome flow) |
| `pnpm nx dev @exodus/report` | report HTTP API (admin reports), http://localhost:3003 |
| `pnpm nx dev:projection @exodus/report` | report read model from account events |
| `pnpm nx dev:asyncevent @exodus/report` | audit log (`AuditLogged`) |
| `pnpm nx dev @exodus/web` | web app, http://localhost:3000 (proxies `/api/*` to the services above) |

```bash
pnpm nx run-many -t dev dev:projection dev:asyncevent -p @exodus/auth @exodus/account @exodus/report
pnpm nx dev @exodus/web
```

Registration needs both projections: without them a new member gets `401` on login. The web app:
[frontend.md](frontend.md).

Ports: Kafka `localhost:9192-9194`, Redis `6380`, MongoDB `27018`, PostgreSQL `5433`. Each can be moved with an
env var (e.g. `MONGODB_PORT=27019 pnpm infra:up`). Adminer: `docker compose --profile tools up adminer` (`8080`).

### Sign in as the backoffice admin

The account service creates a predefined admin on startup when `BOOTSTRAP_ADMIN_EMAIL`,
`BOOTSTRAP_ADMIN_USERNAME` and `BOOTSTRAP_ADMIN_PASSWORD` are all set (defaults in `.env.sample`:
`admin@exodus.local` / `admin`; the password is empty, so set one of at least 12 characters in `.env`, or
`account` does not start). It goes through normal registration,
does nothing if the account already exists, and never changes its password. Once auth's projection has run, sign
in at http://localhost:3000/login as `admin` with that password: you land on `/backoffice/accounts`.

## 3. Deploy locally (containers)

The same images as Kubernetes, built from the root `Dockerfile`, with health checks and migrations first:

| Command | Starts |
|---|---|
| `pnpm docker:up` | infrastructure + migrations + every service workload + the web app on http://localhost:3000 |
| `pnpm docker:up:account` | account app + projection + async-event (+ infrastructure, migrations); signed-in routes also need auth |
| `pnpm docker:up:auth` | auth app + projection (+ infrastructure, migrations) |
| `pnpm docker:up:report` | report app + projection + async-event (+ infrastructure, migrations); needs auth and account for data |
| `pnpm docker:down` | stops everything |

Compose reads `BOOTSTRAP_ADMIN_PASSWORD` (empty = no admin; at least 12 characters otherwise) and `FEATURE_FLAGS` (default
`admin-accounts,admin-reports`) from `.env`.

Logs: `docker compose logs -f <service>` (e.g. `auth-projection`); status: `docker compose ps`.

Every port is published on `127.0.0.1` only (MongoDB, Redis and Postgres have no password in this stack). On a
remote test server, reach it through an SSH tunnel and use the same localhost URLs on your machine:
`ssh -N -L 3000:localhost:3000 -L 27018:localhost:27018 <server>`, then http://localhost:3000 (the web app
forwards `/api/*` to every service) and MongoDB Compass at `mongodb://localhost:27018/?directConnection=true`.

Kubernetes on a throw-away single-node cluster, k3s only (images are imported with `k3s ctr`):
`pnpm deploy:k8s:test [auth|account|report|web]`
creates the namespace, test infrastructure, secrets (including a generated admin password), the migration Job
and the charts, then runs the smoke test; `pnpm deploy:k8s:test --delete` removes it all. Real environments: [environments.md](environments.md).

Each image build adds about 1 GB of Docker build cache. On a shared or small machine, clean up afterwards:
`docker builder prune -f` (and `pnpm deploy:k8s:test --delete` when the test cluster is no longer needed).

## 4. Test

| Command | What | Needs |
|---|---|---|
| `pnpm typecheck` / `pnpm lint` | types, lint | nothing |
| `pnpm test` | unit + integration (real Nest apps on an in-memory MongoDB replica set) | nothing (first run downloads `mongod`, ~80 MB) |
| `pnpm test:web` | web app (Vitest + Testing Library, `apps/web/tests`) | nothing |
| `TEST_RETRIES=0 pnpm test` | same, retries off: use it to validate a change | nothing |
| `pnpm test:postgres` | PostgreSQL suites (PGlite), after uncommenting the fixtures | nothing |
| `pnpm test:e2e` | end-to-end smoke test against running services | services from step 2 or 3 |

`pnpm test:e2e` (`tools/e2e/smoke.sh`, defaults `AUTH_URL=http://localhost:3002`,
`ACCOUNT_URL=http://localhost:3001`) registers a member, waits until login works through the auth projection,
then checks `/auth/me`, `/accounts/me`, refresh rotation and reuse, a taken email (409) and roles (401/403).
With `ADMIN_PASSWORD` (`ADMIN_USERNAME`, default `admin`) it also signs in as the admin and runs
create/list/update/delete; with `REPORT_URL` it checks the audit entries and the summary; with `WEB_URL` the web
app and its `/api/*` forwarding.

Try it by hand:

```bash
curl -s localhost:3001/accounts/register -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","username":"ada","password":"correct horse battery staple"}'   # 201
curl -s localhost:3002/auth/login -H 'content-type: application/json' \
  -d '{"identifier":"ada","password":"correct horse battery staple"}'   # tokens (401 for a moment first)
curl -s localhost:3001/accounts/me -H "authorization: Bearer <accessToken>"
```

Every endpoint: [api/auth.md](../api/auth.md), [api/account.md](../api/account.md), [api/report.md](../api/report.md). How to prove a change
works: [validation.md](validation.md). CI runs the same checks: `.github/workflows/ci.yaml` (manual only for now).
