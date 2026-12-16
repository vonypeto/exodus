# 011 — Observability: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

Add the request log, request id, readiness and metrics once in the shared HTTP setup and bootstrap, so every
service gets them through `configureHttpApp` / `startHttpApp`. Today `@exodus/logger` already writes JSON
(`LOG_FORMAT=json`) with redaction, `GET /health` is a constant liveness answer, non-HTTP modes write a
`./health` file once started, and there are no metrics or alerts. A new ADR records the metrics stack once
chosen (spec open question).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Request log + request id | `packages/nestjs-infra/src/libs/http.ts` (`configureHttpApp`) | new |
| Structured logger | `packages/logger/src/libs/logger.ts` | reused |
| Liveness / readiness | `packages/nestjs-infra/src/libs/health.ts`, `bootstrap.ts` (`writeHealthFile`) | changed |
| Probes | `deploy/helm/exodus-lib/templates/_workloads.tpl` (readiness points at `/health` today) | changed |
| Metrics | to decide | new |
| Lag (consumers, projections) | `packages/async-event-module`, `packages/arque` | changed |

## Data and events

None.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Readiness checks a slow dependency | Probe times out, pod leaves the load balancer | Short timeouts; liveness stays independent so pods are not restarted |
| Metrics backend down | Metrics lost, service unaffected | Observability must never fail a request |
| Log volume grows with traffic | Higher log cost | Health and metrics routes are not logged (FR-2) |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | not covered (planned) |
| AC2 | not covered (planned) |
| AC3 | not covered (planned) |
| AC4 | not covered (planned) |
| AC5 | not covered (planned) |

## Tasks

- [ ] Choose the metrics and alerting stack; ADR
- [ ] Request log line and request id in `configureHttpApp`
- [ ] Readiness route that checks the database and broker; point the chart's `readinessProbe` at it
- [ ] HTTP latency metrics
- [ ] Consumer and projection lag metrics, including non-HTTP workloads
- [ ] Lag alert (> 1 minute)
- [ ] Integration specs for AC1–AC3

## Risks and follow-ups

- Every AC is untested until built.
- Readiness that checks shared infrastructure can take every pod out at once during an outage; decide
  which dependencies count.
