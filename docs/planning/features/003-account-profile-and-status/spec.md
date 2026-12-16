# 003 — Account profile and status: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Members need to see their account and keep their details current. Admins need to stop an account from being
used (abuse, fraud, chargebacks) and undo that later. A suspension only helps if it takes effect everywhere, not
just on the account record: the member must lose the ability to sign in and to stay signed in.

## Users and stories

- **As a** member **I want** to see my account right after registering **so that** I know it worked.
- **As a** member **I want** to change my first name, last name and phone number **so that** my details are right.
- **As an** admin **I want** to suspend an account with a reason **so that** the member can no longer use the
  product.
- **As an** admin **I want** to reactivate a suspended account **so that** the member can sign in again.
- **As an** auditor **I want** every profile and status change recorded with who made it **so that** I can trace it.

## Acceptance criteria

### AC1 — A new member sees their account at once

- **Given** a member who registered a moment ago
- **When** they open their account straight away
- **Then** they see their own account with its email, username and status

### AC2 — A member updates their own profile

- **Given** a signed-in member with a first and last name
- **When** they change only their phone number
- **Then** they see the new phone number and the same first and last name

### AC3 — A deleted account cannot be changed

- **Given** an account that was deleted
- **When** anyone tries to change it (FR-8)
- **Then** they are told the account is deleted and nothing changes

### AC4 — An admin suspends an account

- **Given** an active account and a signed-in admin
- **When** the admin suspends it with a reason
- **Then** the account is shown as suspended

### AC5 — Setting the current status again is harmless

- **Given** an active account
- **When** an admin sets it to active again
- **Then** the request succeeds and the account is still active
- **And** no audit entry is added

### AC6 — Members cannot change account status

- **Given** a signed-in member who is not an admin
- **When** they try to suspend an account
- **Then** they are refused as not allowed

### AC7 — A suspended member cannot sign in

- **Given** an account that was suspended and the sign-in side has processed it
- **When** the member signs in with the right password
- **Then** they are told their account is disabled

### AC8 — Suspension ends existing sessions

- **Given** a member who was signed in before being suspended
- **When** their app tries to renew the session after the suspension was processed
- **Then** the renewal is refused

### AC9 — Reactivation restores sign-in

- **Given** a suspended account
- **When** an admin sets it back to active and the sign-in side has processed it
- **Then** the member can sign in again with their password

### AC10 — Status changes are audited

- **Given** an active account and a signed-in admin
- **When** the admin suspends it with a reason
- **Then** the audit log gets an entry naming the admin, the account, the new status and the reason

### AC11 — Changes reach the admin views

- **Given** an admin suspended a member
- **When** the account list catches up
- **Then** admins see the member as suspended in the list

### AC12 — The web account page saves the name

- **Given** a signed-in member on the web account page
- **When** they change their first or last name and press Save
- **Then** the page shows "Saved" and the new values

### AC13 — The web account page needs sign-in

- **Given** a visitor who is not signed in
- **When** they open the web account page
- **Then** they are sent to the sign-in page

### AC14 — An admin changes a status on the backoffice accounts page

- **Given** an admin on the backoffice accounts page and an active member in the list
- **When** the admin picks "Suspended" in that member's status control and confirms the change
- **Then** the row shows "Suspended" at once, without reloading the list

## Requirements

- **FR-1** A signed-in member can always read their own account, also before the account list has caught up with
  their registration.
- **FR-2** A member can change only their first name (up to 100 characters), last name (up to 100 characters) and
  phone number (a valid international number); email, username, roles and status cannot be changed this way.
- **FR-3** Only the fields sent change; the others keep their values.
- **FR-4** Every profile change is recorded in the audit log with the member as actor and only the fields sent.
- **FR-5** Only admins change a status: active, inactive, suspended, pending or deleted, with an optional reason
  of up to 500 characters.
- **FR-6** Setting the status an account already has succeeds and records nothing.
- **FR-7** Suspended, inactive and deleted accounts cannot sign in and all their sessions end; setting active
  allows sign-in again. Sessions ended by a block stay ended.
- **FR-8** A deleted account can no longer change profile or status (deleting itself is in
  [004](../004-backoffice-account-management/spec.md)).
- **FR-9** Every real status change is recorded in the audit log with the admin, the account, the new status and
  the reason.
- **FR-10** Recording an audit entry never fails the change.
- **FR-11** The web account page shows username, email and status and lets the member edit first and last name.
- **FR-12** The backoffice accounts page offers active, suspended and inactive in each row's status control
  (pending is not offered; deleted is the delete action) and shows the new status at once.
- **FR-13** The admin views reflect every profile and status change; processing the same change twice gives
  the same result as once.

## Success criteria

- In normal operation a suspended member can neither sign in nor renew a session within 5 seconds of the admin's
  action.
- Any access the member already had ends within 15 minutes of the suspension at the latest.
- A member never gets "not found" for their own account right after registering.

## Out of scope

- Changing email, username, password or roles.
- Admin listing, admin profile edits and deletion: [004](../004-backoffice-account-management/spec.md).
- Reading the audit log: [005](../005-reports-and-audit-log/spec.md).
- Ending access already granted before it expires.
- Stopping admins from suspending themselves or the last admin ([backlog](../../backlog.md)).

## Open questions

None.
