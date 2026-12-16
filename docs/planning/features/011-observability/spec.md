# 011 — Observability: spec

- **Status:** planned
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Operators cannot see what the services are doing. Request traffic leaves no trace below warnings, the
health check says "ok" even when a database is unreachable, and nobody is told when a consumer or projection
falls behind, which shows up to members as sign-in failing right after registration or stale admin pages.

## Users and stories

- **As an** operator **I want** one log line per request with a request id **so that** I can follow a
  failing call across services.
- **As an** operator **I want** readiness to reflect the service's dependencies **so that** traffic is not
  sent to an instance that cannot serve it.
- **As an** operator **I want** latency and lag figures with alerts **so that** I learn about a slowdown
  before members do.

## Acceptance criteria

### AC1 — Every request leaves one log line

- **Given** a running service
- **When** a client sends it any request other than a health or metrics check
- **Then** exactly one structured line is written with the kind of request, the entry point, the result, the
  duration and the request id
- **And** it contains no request body, password or token

### AC2 — A request id follows the request

- **Given** a client request with or without a request id
- **When** the service answers
- **Then** the response carries the request id (the client's, or a new one)
- **And** every log line written for that request has the same id

### AC3 — Readiness fails when a dependency is down

- **Given** a running service whose database becomes unreachable
- **When** the platform checks readiness and liveness
- **Then** readiness reports not ready
- **And** liveness still reports alive, so the instance is not restarted

### AC4 — Request latency is measurable per entry point

- **Given** traffic on a service
- **When** an operator reads its metrics
- **Then** request counts and latency per entry point and result are available

### AC5 — Lag over one minute raises an alert

- **Given** a consumer or projection that falls more than 1 minute behind
- **When** the lag persists
- **Then** an alert names the service and the consumer or projection

## Requirements

- **FR-1** Log lines must stay structured and redact secrets, as logs do today.
- **FR-2** Health and metrics checks must not require sign-in and must not be logged per request.
- **FR-3** Workloads that take no client requests (consumers, projections) must expose readiness and lag too.

## Success criteria

- Any failed request can be traced by its id in under a minute.
- A lagging consumer or projection is alerted within 2 minutes of crossing the threshold.

## Out of scope

- Distributed tracing across services.
- Dashboards beyond what the alert needs.

## Open questions

- `[NEEDS CLARIFICATION: which metrics and alerting stack (and who receives alerts)?]`
- `[NEEDS CLARIFICATION: should the request id also travel inside async events and domain events?]`
- `[NEEDS CLARIFICATION: how should workloads that take no client requests expose metrics: answer when asked,
  or send them out?]`
