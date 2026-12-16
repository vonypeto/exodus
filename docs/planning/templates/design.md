# NNN — <feature name>: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** YYYY-MM-DD

> Diagrams and contracts for this feature only. The full API reference stays in `docs/api/`, the whole
> system in `docs/architecture/`: link to them, don't copy them.

## Architecture

The components this feature touches (highlight new or changed ones).

```mermaid
flowchart LR
    C["Client"] -->|HTTPS| S["service"]
    S --> DB[("database")]
```

## Flows

One sequence diagram per main flow. Show each request and its response (method, path, status) and each
event with its name.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Service
    C->>S: POST /path {field}
    S-->>C: 201 {id}
```

## Contracts

Short request and response examples for each endpoint or event this feature adds or changes.

**`POST /path`**

```http
POST /path
Content-Type: application/json

{ "field": "value" }
```

```json
201 Created
{ "id": "…" }
```

Errors: `400` (invalid input, Nest's `{ statusCode, message[], error }`), `409 IDENTITY_TAKEN`, … (full
list and error bodies: `docs/api/<service>.md`).

## Data model

Fields and indexes this feature owns (an `erDiagram` only when there is more than one related record).
