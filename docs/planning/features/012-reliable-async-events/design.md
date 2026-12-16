# 012 — Reliable async events: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

Target. Today the account service writes the event store and Kafka separately
([messaging.md](../../../architecture/messaging.md)).

```mermaid
flowchart LR
    S["account service"] -->|"one transaction"| ES[("Event store<br/>events + outbox (new)")]
    O["Outbox relay (new)"] -->|"poll unsent"| ES
    O -->|"publish"| K{{"Kafka"}}
    K --> P["projections<br/>(account, auth, report)"]
    K --> C["async-event consumers<br/>(account: AccountCreated, report: AuditLogged)"]
```

## Flows

```mermaid
sequenceDiagram
    participant S as account service
    participant DB as Event store
    participant O as Outbox relay
    participant K as Kafka
    participant C as Consumer
    S->>DB: save domain events + outbox rows (one transaction)
    O->>DB: read unsent rows (per-aggregate order)
    O->>K: publish
    O->>DB: mark sent
    K->>C: deliver (at least once)
    C->>C: skip if event id already handled
```

## Contracts

None (event types and payloads are unchanged).

## UI

None: no user interface.

## Data model

Outbox record (fields to confirm in the ADR): event id, target topic or contexts, payload, created at, sent
at (empty until published).
