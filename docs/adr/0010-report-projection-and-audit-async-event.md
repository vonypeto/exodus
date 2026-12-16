# 0010 — Report service: a projection for read models, an async event for the audit log

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

The backoffice needs account statistics (total, by status, registrations per day) and an audit log (who
changed which account, and how). Both must come from the account service without coupling the report service
to its database or its HTTP API (ADR 0009). The domain events carry the facts (account created, status
changed) but not the actor: the signed-in admin is known only to the account controller.

## Decision

A new service, `apps/report` (port 3003), with the same layout and modes as account:

| Data | Mechanism | Details |
|---|---|---|
| Report read model (`report_accounts`) | Projection of account domain events | `--mode projection --projections account`, id `report.projection.account`, from `MemberAccountCreated` / `MemberAccountStatusChanged`; only id, status and dates |
| Audit log (`audit_logs`) | Async event `AuditLogged` | The account controller dispatches it to `[AsyncEventContexts.Report]` after every real change made through the API (`actor`, `action`, `target`, `changes`, never secrets); `--mode asyncevent` stores it, idempotent on the event id |

- Summaries are computed in the database (MongoDB `$facet`/`$group`, PostgreSQL `GROUP BY`), not in Node; only
  the total is summed in the service from the per-status counts.
- A failed `AuditLogged` dispatch is logged and does not fail the request, like every async event.
- Admin only: `GET /reports/accounts/summary`, `GET /reports/audit` (cursor pages).

## Alternatives considered

| Option | Why not |
|---|---|
| Report queries the account read model or calls account over HTTP | Cross-service data or availability coupling (ADR 0009) |
| Audit log from the domain events (projection) | The actor is not in the domain event; adding it to every event mixes request metadata into the aggregate's history |
| Read model from an async event | Not replayable: a new or rebuilt report database could not be filled from history |
| Statistics in the account service | Mixes backoffice reporting into the write service; report can scale and change on its own |

## Consequences

- Positive: the read model can be rebuilt from the event store; the audit log records who did it; account
  stays the only writer.
- Negative: the audit log is best-effort: a change whose `AuditLogged` dispatch fails is not audited (it is
  logged). Upgrade if audits must be complete: a transactional outbox in the account service.
- Negative: both data sets are eventually consistent; the backoffice may lag a change by a moment.
- Follow-ups: the projection receives only events routed after it first registers its stream (same gap as
  auth's projection, ADR 0009); start `report-projection` before relying on the totals.
