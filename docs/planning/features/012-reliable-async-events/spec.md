# 012 — Reliable async events: spec

- **Status:** planned
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

A change is saved first and announced to other services second, as two separate steps. If the service
crashes or the message broker is unavailable between them, the change is kept but never announced: sign-in
may not learn about a new member, report totals miss it, and the audit log silently loses the entry (today
the failure is only logged). Audits and cross-service data must be complete.

## Users and stories

- **As an** auditor **I want** every admin change to reach the audit log **so that** the log is complete.
- **As a** member **I want** to sign in after registering even if a service restarted in between **so that**
  registration never leaves me locked out.
- **As an** operator **I want** a broker outage to delay events, not lose them **so that** recovery needs no
  manual replay.

## Acceptance criteria

### AC1 — A crash between saving and announcing loses nothing

- **Given** a change has been saved
- **When** the service crashes before the change is announced, and then restarts
- **Then** the change is announced
- **And** every consuming service handles it once

### AC2 — Events raised during a broker outage are delivered after it

- **Given** the message broker is unavailable
- **When** an admin changes an account and a member registers
- **Then** once the broker is back, the audit entry is recorded and the welcome flow runs, each once

### AC3 — A repeated announcement is handled once

- **Given** a change that was announced twice (a retry after a crash)
- **When** consumers receive both copies
- **Then** the read models, audit log and side effects reflect it once

### AC4 — Requests do not wait for the broker

- **Given** the message broker is unavailable
- **When** a member registers
- **Then** they are told the account was created

## Requirements

- **FR-1** A change and the record that it must be announced must be saved together or not at all.
- **FR-2** Unannounced changes must be retried until delivered, in the order they were saved per
  aggregate.
- **FR-3** Consumers must stay idempotent on the event id.
- **FR-4** It must work with both supported event-store databases.

## Success criteria

- 0 lost audit entries or account events across a service crash or a broker outage.
- Events raised during an outage are delivered within 1 minute of the broker returning.

## Out of scope

- Exactly-once delivery at the broker level (at-least-once plus idempotent consumers is the target).
- Backfilling projections that started after events were routed ([backlog](../../backlog.md)).

## Open questions

- `[NEEDS CLARIFICATION: how long must a service remember an event it already handled, so a late repeat is
  still ignored?]`

How changes are kept until announced, and where the announcing runs, are technical choices for the
[plan](plan.md#tasks).
