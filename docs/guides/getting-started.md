# Getting started

## Prerequisites

- Node.js **≥ 24 LTS** (`nvm use`, reads `.nvmrc`), pnpm **≥ 10** (`corepack enable`)
- Docker (only to run Kafka/Redis/MongoDB/PostgreSQL locally; tests don't need it)

## 1. Install and verify

```bash
pnpm install
pnpm typecheck
pnpm test          # unit + integration (starts an in-memory mongod; first run downloads it, ~80 MB)
```

## 2. Configure

```bash
cp .env.sample .env
```

Every key is documented in `.env.sample`. Dev commands load `.env` via `node --env-file=.env`.
In development the auth service generates an ephemeral signing key; set `AUTH_JWT_PRIVATE_KEY` in any shared
environment so tokens survive restarts:

```bash
openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt
```

## 3. Start infrastructure

```bash
pnpm infra:up      # Redpanda x3, Redis, MongoDB, PostgreSQL
pnpm migrate -- --driver=mongo
```

Ports: Kafka `localhost:9192-9194`, Redis `6380`, MongoDB `27018`, PostgreSQL `5433`, Adminer `8080`
(`docker compose --profile tools up adminer`).

## 4. Run the services

```bash
pnpm nx dev @exodus/auth                 # http://localhost:3002
pnpm nx dev @exodus/account              # http://localhost:3001
pnpm nx dev:projection @exodus/account   # builds the accounts read model
pnpm nx dev:asyncevent @exodus/auth           # reacts to account status changes
```

## 5. Try it

```bash
curl -s localhost:3002/auth/register -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","username":"ada","password":"correct horse battery staple"}'
# -> { "tokenType": "Bearer", "accessToken": "…", "refreshToken": "…", "expiresIn": 900 }

curl -s localhost:3001/accounts/me -H "authorization: Bearer <accessToken>"
```

See [api/auth.md](../api/auth.md) and [api/account.md](../api/account.md) for every endpoint.

## 6. Build images

```bash
pnpm nx build @exodus/auth && pnpm nx docker:build @exodus/auth
docker compose --profile services up
```
