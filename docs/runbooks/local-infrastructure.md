# Runbook: local infrastructure

```bash
pnpm infra:up       # start Redpanda x3, Redis, MongoDB, PostgreSQL
pnpm infra:down     # stop (data kept in volumes)
docker compose down -v   # stop and DELETE all local data
docker compose --profile tools up -d adminer   # Postgres UI on :8080
```

| Service | Host address | In-container address |
|---|---|---|
| Redpanda (Kafka API) | `localhost:9192,9193,9194` | `redpanda-N:9092` |
| Redis | `localhost:6380` | `redis:6379` |
| MongoDB | `localhost:27018` | `mongodb:27017` |
| PostgreSQL | `localhost:5433` (`app_user` / `app_password`, dev only) | `postgres:5432` |

Redpanda has two listeners: `external` (advertised as `localhost:919N`) for processes on your machine and
`internal` (advertised as `redpanda-N:9092`) for containers. Using the wrong one makes clients connect and
then hang.

## Reset a service's data

```bash
docker compose exec mongodb mongosh --eval 'db.getSiblingDB("auth").dropDatabase()'
pnpm migrate -- --driver=mongo
```

Rebuilding a projection: drop its data and its checkpoints in the event store, then restart it — it replays
from the stream. Account read model: `account.accounts`, projection `account.projection.account`. Auth
credentials: `auth.credentials`, projection `auth.projection.account` (sessions are not rebuilt; users sign in
again). Report read model: `report.report_accounts`, projection `report.projection.account` (`report.audit_logs`
comes from async events and cannot be rebuilt this way).

Full stack in containers (migrations run first, then every workload): `docker compose --profile services up
--build`; check it with `tools/e2e/smoke.sh`.
