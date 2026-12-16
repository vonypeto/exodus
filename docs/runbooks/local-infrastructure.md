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
docker exec -it local-mongodb mongosh --eval 'db.getSiblingDB("auth").dropDatabase()'
pnpm migrate -- --driver=mongo
```

Rebuilding the account read model: drop `account.accounts` and the projection checkpoints for
`account.projection.account` in the event store, then restart the projection — it replays from the stream.
