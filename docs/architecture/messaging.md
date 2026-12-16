# Messaging: event sourcing, async events, Kafka and Redis

## Two kinds of events

| | Domain events (Arque) | Integration events (async-event module) |
|---|---|---|
| Purpose | Source of truth for an aggregate's state; state other services must own | Side effects after something happened |
| Example | `MemberAccountCreated`, `MemberAccountStatusChanged` | `AccountCreated` (welcome email, CRM, analytics), `AuditLogged` (audit log, ADR 0010) |
| Defined in | `@exodus/common` `EventType` (numeric, permanent) | `@exodus/common` `AccountAsyncEventType`, `AuditAsyncEventType` (`types/async-event/`) |
| Stored | Event store (Mongo or Postgres), immutable | Kafka topic `async-event-<context>` only |
| Consumed by | Projections: the owner's read model and other services' state (`auth.projection.account` builds credentials, `report.projection.account` the report read model) | `asyncevent` mode of the target services |
| Guarantee | At-least-once to projections; dedup by aggregate version | At-least-once; Redis dedup by event id (TTL) |

Creating or changing state is a command on an aggregate; see [ADR 0009](../adr/0009-services-communicate-through-async-events.md)
for where each mechanism is used. Other services consume a service's domain events only through a projection;
they never query its read model.

Async events name their targets at the dispatch: `dispatcher.dispatch([AsyncEventContexts.Account], event)`.
Each context is one topic, so `[Account, Wallet]` sends one message per service.

## Event sourcing write path

```mermaid
sequenceDiagram
    autonumber
    participant S as AccountService
    participant AG as Arque aggregate
    participant ES as Event store
    participant K as Kafka exodus.main
    participant B as Broker (account projection mode)
    participant P as Projection
    participant AP as Auth projection
    participant RP as Report projection

    S->>AG: process(command, ctx = account id)
    AG->>AG: command handler (rules) -> events
    AG->>ES: save events (version CAS)
    AG->>K: publish events (partition by ctx)
    K->>B: route to projection streams
    B->>P: exodus.account.projection.account
    B->>AP: exodus.auth.projection.account
    B->>RP: exodus.report.projection.account
    P->>P: skip if version is at or below the checkpoint, apply, save checkpoint
```

The broker runs in the account service's projection workload, so auth's and report's projections receive nothing
while that workload is down.

Partition key = aggregate id, so events of one account stay ordered.

## Kafka + Redis together

```mermaid
flowchart LR
    Svc["Service"] -->|"dispatch now"| Topic[["async-event-{context}"]]
    Svc -->|"dispatch with delay"| Bull[("Redis · BullMQ")]
    Bull -->|"when due"| Topic
    Topic --> Consumer["@AsyncEventHandler"]
    Consumer -->|"seen this event id?"| Dedup[("Redis · SET NX PX")]
    Consumer --> Work["side effect (idempotent)"]
    API["HTTP route"] -->|"@Idempotent key"| Lock[("Redis · Redlock + result cache")]
```

| Need | Kafka alone | Added with Redis |
|---|---|---|
| Fan-out, ordering per key, replay | ✅ | — |
| Deliver later (retries, reminders) | ❌ | BullMQ delayed jobs |
| Skip duplicate deliveries | ❌ | `SET NX PX` per event id |
| Same answer for a retried HTTP request | ❌ | `@Idempotent` (Redlock + cached result) |
| Brute-force counters | — | `RedisLoginThrottler` |

Correctness never depends on Redis alone: unique indexes, aggregate version checks and compare-and-set
updates in the database are the real guarantees; Redis reduces duplicate work.

## Durability and errors

- The MongoDB event store writes with `majority` write concern: an acknowledged event survives a primary
  failover (a single-node replica set acknowledges at once).
- A projection or Kafka handler that fails, and every retry, is logged to stderr whether `DEBUG` is set or
  not.

## Known limitation

Arque writes the event store and then publishes to Kafka (dual write). A crash between the two leaves an
event stored but unpublished until replayed. Follow-up: transactional outbox or change-stream publisher
(see [ADR 0002](../adr/0002-event-sourcing-with-arque.md)).
