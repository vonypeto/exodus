# 005 — Reports and audit log: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Admins cannot see how many accounts exist, in which state, or how registrations trend, and nobody can tell
who changed an account. Reporting must not slow down or depend on the account service, and the record of
changes must come with the admin who made them.

## Users and stories

- **As an** admin **I want** account totals by status and registrations per day **so that** I can see growth
  and problems at a glance.
- **As an** admin or auditor **I want** a log of every account change with who made it **so that** I can
  answer "who did this, and when".

## Acceptance criteria

### AC1 — A new account is counted

- **Given** the report shows the current totals
- **When** a member registers
- **Then** a moment later the total and the "active" count are each one higher
- **And** today's registrations are one higher

### AC2 — A status change moves the account between counts

- **Given** an active account is counted as "active"
- **When** an admin suspends it
- **Then** a moment later it is counted as "suspended" and no longer as "active"
- **And** the total is unchanged

### AC3 — Registrations per day cover the chosen period

- **Given** accounts registered today, yesterday and 40 days ago
- **When** an admin views the last 7 days
- **Then** the report lists yesterday and today, oldest first, with their counts
- **And** days without registrations and the account from 40 days ago are left out of the per-day list, but
  every account is in the totals

### AC4 — A repeated registration event is counted once

- **Given** an account the report already counts
- **When** its registration reaches the report a second time
- **Then** the total is unchanged

### AC5 — An invalid period is refused

- **Given** a signed-in admin
- **When** the admin asks for a period of 0 days (or more than 366)
- **Then** the request is refused as invalid

### AC6 — An account change appears in the audit log

- **Given** an admin changes an account
- **When** the report receives the change notice
- **Then** the audit log shows the action, the account, the admin, the changed fields and the time

### AC7 — A repeated change notice is logged once

- **Given** a change notice already in the audit log
- **When** the same notice is delivered again
- **Then** the audit log still shows it once

### AC8 — The audit log is newest first, a page at a time

- **Given** three audit entries
- **When** an admin views the log two at a time
- **Then** the first page shows the two newest and says more exist
- **And** the next page shows the oldest

### AC9 — Self-registration has no admin

- **Given** a visitor registers on their own
- **When** an admin views the audit log
- **Then** the "created" entry shows "self" as who made it

### AC10 — Only admins see reports

- **Given** a signed-in member, or a visitor who is not signed in
- **When** they ask for the totals or the audit log
- **Then** the member is refused as not allowed and the visitor as not signed in

### AC11 — The reports page shows the totals

- **Given** an admin with the reports page switched on
- **When** the admin opens the reports page
- **Then** the page shows the total ("Accounts") and one figure each for active, pending, suspended, inactive
  and deleted, with 0 for a status that has no accounts

### AC12 — The reports page lists registrations per day

- **Given** an admin on the reports page
- **When** the admin picks "Last 7 days"
- **Then** the page lists each of those days that had registrations, with its count
- **And** it shows "No registrations in this period." when there were none

### AC13 — The reports page shows the audit log

- **Given** an admin on the reports page and more than 20 audit entries
- **When** the admin presses "Load more" under the audit log
- **Then** older entries are added below the 20 newest

## Requirements

- **FR-1** The report service must keep its own copy of each account's id, status and dates, built from the
  account service's recorded history; it must not read the account service's data or call it.
- **FR-2** Totals must count every account the report knows, overall and by status.
- **FR-3** Registrations per day must cover the last N UTC calendar days including today (N 1–366, default
  30), oldest first, leaving out days with none.
- **FR-4** Totals and registrations per day must come back in one request, quickly enough for the page to
  show them at once, also with many accounts.
- **FR-5** Processing the same registration again must not count an account twice.
- **FR-6** The audit log must store each change notice once, keyed by the notice's id, even when delivered
  more than once.
- **FR-7** Each audit entry must hold who (empty for self-registration), the action (created, updated,
  status changed, deleted), the account, the changed fields and the time; never a secret.
- **FR-8** The audit log must be listed newest first, page by page without skips or repeats.
- **FR-9** Totals and the audit log must be readable by admins only.
- **FR-10** The reports page must be hidden unless the `admin-reports` flag is on
  ([006](../006-feature-flags/spec.md)).

## Success criteria

- A registration or status change is reflected in the totals within a few seconds while the report is running.
- An admin change is in the audit log within a few seconds, exactly once.
- The account service keeps working when the report service is down.

## Out of scope

- Filtering or searching the audit log (by account, admin or date).
- Auditing anything other than account changes; auditing sign-ins.
- A guaranteed audit for every change (see the plan's risks).
- Reports on events from before the report first started ([backlog](../../backlog.md)).
- Exporting reports.

## Open questions

None.
