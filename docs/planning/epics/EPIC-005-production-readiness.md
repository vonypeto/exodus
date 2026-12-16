# EPIC-005 — Production readiness

- **Status:** planned
- **Owner:** platform · **Updated:** 2026-12-16
- **Goal:** the whole stack runs end to end in containers, every change is checked by CI, and operators see
  health, metrics and alerts.
- **Out of scope:** multi-region, autoscaling policies.

## Stories

### 005.1 — End-to-end run in Docker

**Acceptance criteria:** **Given** `pnpm infra:up` and both services **When** a member registers, an admin
suspends them **Then** sign-in fails and the read model shows `SUSPENDED` within 5 seconds.

Started: `docker compose --profile services up --build` runs migrations and every workload, and
`tools/e2e/smoke.sh` covers register → login through the auth projection, `/accounts/me`, refresh and roles
(not yet the suspension). Helm charts (`apps/*/helm`, `deploy/helm/exodus-lib`) and a k3s test deploy
(`deploy/k8s/test/deploy.sh`) exist.

### 005.2 — CI pipeline

**Acceptance criteria:** every pull request runs typecheck, lint, tests (MongoDB) and the PostgreSQL suites,
builds both bundles and boots them; a red check blocks merge.

### 005.3 — Observability

**Acceptance criteria:** structured JSON logs with request ids; `/health` and readiness probes; metrics for HTTP
latency, consumer lag and projection lag; alerts when lag exceeds 1 minute.

### 005.4 — Reliable async events (outbox)

**Acceptance criteria:** **Given** a crash between saving an event and publishing it **When** the service
restarts **Then** the async event is still delivered exactly once to consumers' handlers.

## Technical analysis (outbox)

```mermaid
sequenceDiagram
    participant S as account service
    participant DB as Event store
    participant O as Outbox relay
    participant K as Kafka
    S->>DB: save domain event + outbox row (one transaction)
    O->>DB: poll unsent outbox rows
    O->>K: publish async event
    O->>DB: mark sent
```
