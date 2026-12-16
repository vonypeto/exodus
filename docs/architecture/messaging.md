# Messaging: event sourcing, async events, Kafka and Redis

## Two kinds of events

| | Domain events (Arque) | Integration events (async-event module) |
|---|---|---|
| Purpose | Source of truth for an aggregate's state | Tell *other* services something happened |
| Example | `MemberAccountCreated`, `MemberAccountStatusChanged` | `AccountCreated`, `AccountStatusChanged` |
| Defined in | `@exodus/common` `EventType` (numeric, permanent) | `@exodus/common` `AccountAsyncEventType` (`types/async-event/`) |
| Stored | Event store (Mongo or Postgres), immutable | Kafka topic `async-event-<context>` only |
| Consumed by | Projections of the *same* service | `async` mode of other services |
| Guarantee | At-least-once to projections; dedup by aggregate version | At-least-once; Redis dedup by event id (TTL) |

Services never read another service's event store — that would couple their internals.

## Event sourcing write path

```mermaid
sequenceDiagram
    autonumber
    participant S as AccountService
    participant AG as Arque aggregate
    participant ES as Event store
    participant K as Kafka exodus.main
    participant B as Broker
    participant P as Projection

    S->>AG: process(command, ctx = account id)
    AG->>AG: command handler (rules) -> events
    AG->>ES: save events (version CAS)
    AG->>K: publish events (partition by ctx)
    K->>B: route to projection streams
    B->>P: exodus.account.projection.account
    P->>P: skip if version <= checkpoint, apply, save checkpoint
```

Partition key = aggregate id, so events of one account stay ordered.

## Kafka + Redis together

```mermaid
flowchart LR
    Svc["Service"] -->|"dispatch now"| Topic[["async-event-<context>"]]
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

## Known limitation

Arque writes the event store and then publishes to Kafka (dual write). A crash between the two leaves an
event stored but unpublished until replayed. Follow-up: transactional outbox or change-stream publisher
(see [ADR 0002](../adr/0002-event-sourcing-with-arque.md)).
