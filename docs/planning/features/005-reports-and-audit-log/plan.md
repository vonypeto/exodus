# 005 — Reports and audit log: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

A new service, `apps/report`, with three modes: `app` (admin HTTP API), `projection` (its own account read
model from the account domain events) and `asyncevent` (stores `AuditLogged`). The read model is a
projection so it can be rebuilt from the event store; the audit log is an async event because only the
account controller knows the actor. Decisions and alternatives: [ADR 0010](../../../adr/0010-report-projection-and-audit-async-event.md);
modes: [ADR 0001](../../../adr/0001-monorepo-and-service-modes.md); no cross-service reads:
[ADR 0009](../../../adr/0009-services-communicate-through-async-events.md). The account controller sends
`AuditLogged` ([001](../001-member-registration/plan.md), [003](../003-account-profile-and-status/plan.md),
[004](../004-backoffice-account-management/plan.md)).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Service, modes | `apps/report/src/main.ts`, `program.ts`, `libs/config.ts` (port 3003) | new |
| Admin API | `apps/report/src/apps/app/controllers/report.controller.ts`, `dto/report.dto.ts` | new |
| Account projection (`report.projection.account`) | `apps/report/src/apps/account-projection/` (handlers for `MemberAccountCreated`, `MemberAccountStatusChanged`) | new |
| `AuditLogged` consumer | `apps/report/src/apps/async-event/audit-async-event.service.ts` | new |
| Use cases, idempotency | `apps/report/src/features/report/report.service.ts` | new |
| Repositories and summary readers (MongoDB active, PostgreSQL ready) | `apps/report/src/features/report/repositories/` | new |
| Event type | `packages/common/src/types/async-event/audit.ts`, `AsyncEventContexts.Report` | new |
| Migrations | `apps/migration/migrations/mongo/1797420000-create-report-indexes.ts`, `apps/migration/migrations/postgres/1797420000-create-report-tables.ts` | new |
| Reports page | `apps/web/src/routes/backoffice.reports.tsx` (behind `admin-reports`) | new |
| Deploy | `apps/report/helm/`, `docker-compose.yml` (`report`, `report-projection`, `report-async`) | new |

## Data and events

- **Data:** `report_accounts` and `audit_logs` in the report database (`REPORT_MONGODB_URI` /
  `REPORT_POSTGRES_URI`); fields and indexes in [design.md](design.md#data-model).
- **Domain events (Arque):** consumes `MemberAccountCreated` and `MemberAccountStatusChanged`; produces none.
- **Async events (Kafka):** consumes `AuditLogged` (context `report`, topic `async-event-report`),
  deduplicated for 24 h and idempotent on the event id.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Account's `AuditLogged` dispatch fails | Change not audited; warning logged in account | Best effort ([ADR 0010](../../../adr/0010-report-projection-and-audit-async-event.md)); outbox planned ([012](../012-reliable-async-events/spec.md)) |
| `AuditLogged` redelivered | Deduplicated, then a duplicate id is ignored (AC7) | Kafka delivers at least once |
| Same `MemberAccountCreated` replayed | Duplicate id ignored (AC4) | Projections may replay |
| Status change for an account the report never saw | Update matches nothing; totals miss it | Only when the projection started after the account was created (see risks) |
| Report database down | Report API returns `500`; the `AuditLogged` handler throws, so the event is retried | Account and sign-in are unaffected |
| Report projection or consumer behind | Totals or log lag | Eventually consistent; the page also caches a fetch for 30 s |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | `apps/report/tests/account-projection/account-projection.spec.ts`, `apps/report/tests/app/get-reports-accounts-summary.spec.ts`; end to end: `tools/e2e/smoke.sh` (with `REPORT_URL`) |
| AC2 | `apps/report/tests/account-projection/account-projection.spec.ts`, `apps/report/tests/app/get-reports-accounts-summary.spec.ts` |
| AC3 | `apps/report/tests/app/get-reports-accounts-summary.spec.ts` |
| AC4 | `apps/report/tests/app/get-reports-accounts-summary.spec.ts` |
| AC5 | partly: `apps/report/tests/app/get-reports-accounts-summary.spec.ts` checks `days=0`; more than 366 is not tested |
| AC6 | partly: `apps/report/tests/async-event/audit-logged.spec.ts` checks action, target and actor; end to end: `tools/e2e/smoke.sh`; the changed fields and `at` are not asserted in the consumer test |
| AC7 | `apps/report/tests/async-event/audit-logged.spec.ts` |
| AC8 | `apps/report/tests/app/get-reports-audit.spec.ts` |
| AC9 | not covered |
| AC10 | partly: `apps/report/tests/app/get-reports-accounts-summary.spec.ts` (403, 401), `apps/report/tests/app/get-reports-audit.spec.ts` (403); the audit log's `401` is not asserted |
| AC11 | partly: `apps/web/tests/backoffice.test.tsx` ("a Pending card, audit actions and changes in words…") checks the Pending figure; the total, the other figures and 0 for an empty status are not asserted |
| AC12 | partly: `apps/web/tests/backoffice.test.tsx` ("announced loading, then empty messages…") checks "No registrations in this period."; picking "Last 7 days" and the per-day list are not tested |
| AC13 | not covered |

## Tasks

- [x] `apps/report` with `app`, `projection` and `asyncevent` modes
- [x] Projection of `MemberAccountCreated` / `MemberAccountStatusChanged` into `report_accounts`
- [x] Summary in the database (MongoDB `$facet`, PostgreSQL `GROUP BY`)
- [x] `AuditLogged` type, consumer, idempotent store
- [x] Admin API with cursor pages for the audit log
- [x] Migrations for both drivers; Helm chart and Compose services
- [x] Reports page behind `admin-reports`
- [x] Integration tests for the API, consumer and projection handlers; smoke test checks
- [ ] Add test for AC5: `days=367` is refused
- [ ] Add test for AC6: the stored entry has the event's `changes` and `at`
- [ ] Add test for AC9: a self-registration entry shows "self" (null actor)
- [ ] Add test for AC10: `GET /reports/audit` without a token is `401`
- [ ] Add test for AC11: the reports page shows the total and every status figure, 0 for an empty status
- [ ] Add test for AC12: picking "Last 7 days" lists registrations per day with their counts
- [ ] Add test for AC13: "Load more" adds older audit entries

## Risks and follow-ups

- **Audit is best effort:** a change whose `AuditLogged` dispatch fails is never audited
  ([012](../012-reliable-async-events/spec.md)).
- **New projections see only later events:** accounts created before `report-projection` first started are
  missing from the totals, and their later status changes are dropped. Start the report before relying on
  the totals; a replay/backfill command is in the [backlog](../../backlog.md).
- `byStatus` scans the whole read model on each request; fine at current size, cache or pre-aggregate if it
  grows.
- The audit log has no filter yet; `audit_logs` already has a `target` index for a per-account view.
- UI gap: the audit log's "Account" and "By" columns show account ids, not usernames, so an admin cannot tell
  who changed what without looking the id up.
