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

## UI

Screens this feature adds or changes, built from the shared design system
([ui/design-system.md](../../ui/design-system.md)): don't redefine colours, components or patterns here.
Write "None: no user interface." for backend-only features.

**Mockups:** `../../../ui/features/NNN-name/` (the path from the feature folder; how it works:
[ui/README.md](../../ui/README.md)). Write "None." for a small change without a mockup.

**Screens**

| Screen | Route | Who sees it | Purpose |
|---|---|---|---|
| … | `/path` | signed-in member | … |

**Screen flow**

```mermaid
flowchart LR
    A["Screen A"] -->|action| B["Screen B"]
```

**Wireframe** (one per screen; boxes show layout, not exact styling)

```text
┌───────────────────────────────┐
│ Title                         │
│ [ Field          ]            │
│ [ Primary action ]            │
└───────────────────────────────┘
```

**States:** loading, empty, error, success, no access: what the user sees in each.

**Accessibility:** labels, keyboard path, focus after actions, anything beyond the design-system defaults.

## Data model

Fields and indexes this feature owns (an `erDiagram` only when there is more than one related record).
