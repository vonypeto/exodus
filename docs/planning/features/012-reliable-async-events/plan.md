# 012 — Reliable async events: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

Replace the two dual writes with a transactional outbox: the domain events and an outbox record are saved in
one event-store transaction, and a relay publishes unsent records to Kafka and marks them sent. Today Arque
calls `store.saveEvents` and then `stream.sendEvents` (`packages/arque/src/core/libs/aggregate.ts`), and the
account controller dispatches `AccountCreated` and `AuditLogged` after the change, only logging a failure
(`dispatchSideEffect`). So today, with the broker down, registration fails with a server error: the event is
saved, then `sendEvents` throws (the account exists; a retry gets `409`). AC4 is the target behaviour. Closes
the follow-ups in [ADR 0002](../../../adr/0002-event-sourcing-with-arque.md)
and [ADR 0010](../../../adr/0010-report-projection-and-audit-async-event.md); a new ADR records the choice
between outbox polling and a change-stream publisher.

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Event store write + outbox record | `packages/arque/src/adapters/{mongo,postgres}` (store adapters) | changed |
| Domain event publish | `packages/arque/src/core/libs/aggregate.ts`, `adapters/kafka` | changed |
| Async event dispatch (`AccountCreated`, `AuditLogged`) | `apps/account/src/apps/app/controllers/account.controller.ts`, `packages/async-event-module` | changed |
| Relay | to decide (ADR task below) | new |
| Consumer deduplication (Redis, TTL) | `packages/async-event-module/src/async-event.module.ts` | reused |

## Data and events

- **Data:** an outbox collection/table in the event-store database (MongoDB and PostgreSQL), with an index
  on unsent records; migration in `apps/migration/migrations/<driver>/`.
- **Domain events (Arque):** unchanged types; published through the relay.
- **Async events (Kafka):** `AccountCreated` (account), `AuditLogged` (report): unchanged payloads, sent
  through the relay.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Crash after save, before publish | Record stays unsent | Relay publishes it after restart (AC1) |
| Crash after publish, before mark-sent | Published twice | Consumers deduplicate on the event id (AC3) |
| Broker down | Records accumulate | Relay retries with backoff; requests are unaffected (AC4) |
| Relay down | Events delayed | Alert on outbox age ([011](../011-observability/spec.md)) |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | not covered (planned) |
| AC2 | not covered (planned) |
| AC3 | partly: `apps/report/tests/async-event/audit-logged.spec.ts` (redelivered `AuditLogged` stored once), `apps/account/tests/account-projection/account-projection.spec.ts` (replay-safe) |
| AC4 | partly: `apps/account/tests/app/post-accounts-register.spec.ts` ("still returns 201 when the AccountCreated side effect cannot be dispatched"); a broker that rejects the domain event still fails registration today |

## Tasks

- [ ] ADR: an outbox table polled by a relay, or a change-stream publisher on the event store; whether the
  relay runs in an existing mode (projection) or a new one
- [ ] Outbox write in the same transaction as the event store (both drivers) + migration
- [ ] Relay with retry, per-aggregate order and mark-sent
- [ ] Route `AccountCreated` and `AuditLogged` through the outbox
- [ ] Crash and broker-outage tests for AC1, AC2 and AC4
- [ ] Update ADR 0002 and ADR 0010 when done

## Risks and follow-ups

- Redis deduplication expires after its TTL; a redelivery after that is handled again unless the handler is
  idempotent on its own (the audit log is).
- Outbox volume needs cleanup of sent records.
- A delayed `dispatch` when no delay queue is configured only logs the event id and type; the event is never
  sent, and a delayed job that fails is dropped. Fix: refuse a delayed dispatch without a queue, and retry
  or park failed delayed jobs.
