# 011 — Observability: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

Target. New parts are marked *(new)*.

```mermaid
flowchart LR
    C["Client"] -->|"request id header"| H["HTTP app<br/>request log + request id (new)"]
    H --> L["stdout JSON logs"] --> LA["Log aggregation"]
    H --> HL["/health (liveness)"]
    H --> RD["readiness (new)<br/>database, broker"]
    H --> M["metrics (new)<br/>HTTP latency"]
    W["projection / asyncevent workloads"] --> LG["lag metrics (new)"]
    M & LG --> MS["Metrics store (to decide)"] --> AL["Alert: lag over 1 min (new)"]
```

## Flows

```mermaid
sequenceDiagram
    participant C as Client
    participant H as HTTP app
    participant L as Logger
    C->>H: GET /accounts/me (request id: abc, optional)
    H->>H: take or create request id, start timer
    H-->>C: 200, response carries request id abc
    H->>L: one line {method, route, status, durationMs, requestId}
```

## Contracts

To be defined with the stack choice (header name, readiness path, metric names).

## UI

None: no user interface. Dashboards beyond what the alert needs are out of scope ([spec](spec.md#out-of-scope)).

## Data model

None.
