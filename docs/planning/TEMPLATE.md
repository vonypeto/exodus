# EPIC-NNN — <title>

- **Status:** planned | in progress | done | parked
- **Owner:** <name / agent> · **Updated:** YYYY-MM-DD
- **Goal:** one sentence: the outcome for a user or operator.
- **Out of scope:** what this epic deliberately does not do.

## Stories

### NNN.1 — <story title>

- **Status:** planned
- **As a** <role> **I want** <capability> **so that** <benefit>.

**Acceptance criteria**

1. **Given** <context> **When** <action> **Then** <observable result>.
2. …

**Tests:** `apps/<svc>/tests/<entry-app>/<spec>.spec.ts`

## Technical analysis

- **Where:** modules and files that change; what is reused.
- **Data:** new fields, indexes, migrations (`apps/migration/migrations/<driver>/<ts>-<name>.ts`).
- **Events:** domain events (Arque) and async events (Kafka) added or changed.
- **Failure modes:** what happens on retries, duplicates, timeouts, partial failure.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Service
    C->>S: request
    S-->>C: response
```

## Tasks

- [ ] …

## Risks and open questions

- …
