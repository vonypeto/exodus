# 0002 — Event-source the Account aggregate with Arque

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

Account lifecycle changes (create, profile, suspension) need a reliable audit trail and must be readable in
several shapes (read model now, reporting later).

## Decision

- The Account aggregate is event-sourced with the in-repo Arque library (`packages/arque`): command handlers
  enforce rules, events are appended with optimistic version checks, snapshots every 10 events.
- A projection (`--mode projection --projections account`) builds the `accounts` read model.
- Reads use the read model and fall back to the aggregate while the projection catches up.
- Event payloads never contain secrets; event type ids are permanent.

## Alternatives considered

| Option | Why not |
|---|---|
| CRUD only | No history; harder to rebuild new read models |
| External event store product | Extra infrastructure for a boilerplate |

## Consequences

- Positive: full history; new projections can be replayed; concurrent writes are safe per aggregate.
- Negative: eventual consistency for reads; schema evolution of events needs care.
- **Known risk:** Arque saves to the event store and then publishes to Kafka (dual write). Follow-up: a
  transactional outbox or change-stream publisher. Consumers are idempotent meanwhile.
