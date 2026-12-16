# 004 — Backoffice account management: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Operators need to look after member accounts (find them, fix names, remove them) without touching the
database. A fresh environment also needs a first admin who can sign in to the backoffice, and every change an
admin makes must leave a trace of who did it.

Relies on [001](../001-member-registration/spec.md) AC7, AC8, AC12 (an admin creates a member) and
[003](../003-account-profile-and-status/spec.md) AC3–AC7, AC10, AC14 (status changes, including the accounts page).

## Users and stories

- **As an** operator **I want** a predefined admin to exist as soon as the system starts **so that** a new
  environment can be managed without manual setup.
- **As an** admin **I want** to list and filter accounts, a page at a time, **so that** I can find a member
  among many.
- **As an** admin **I want** to edit a member's details and delete their account **so that** I can handle
  support requests.
- **As an** auditor **I want** every real change to record which admin made it **so that** changes can be
  traced ([005](../005-reports-and-audit-log/spec.md)).

## Acceptance criteria

### AC1 — The predefined admin is created at startup

- **Given** the admin email, username and password are configured and no account uses that email or username
- **When** the account service starts
- **Then** an active account with the admin role exists for that email and username
- **And** the admin can sign in with the configured password

### AC2 — A taken email or username leaves the predefined admin alone

- **Given** the predefined admin's email or username already belongs to an account
- **When** the account service starts again
- **Then** the service starts normally
- **And** no new account is created and the existing one is unchanged

### AC3 — No predefined admin without a password

- **Given** the admin email and username are configured but no password is
- **When** the account service starts
- **Then** no admin account is created

### AC4 — Admins page through accounts, newest first

- **Given** an admin and more accounts than fit on one page
- **When** the admin asks for the next page ("Load more")
- **Then** the next accounts, older than the ones already shown, are added with none repeated or skipped
- **And** "Load more" disappears once the last page is shown

### AC5 — Admins filter accounts by status

- **Given** active and suspended accounts
- **When** an admin filters by "suspended"
- **Then** only suspended accounts are listed

### AC6 — Admins find accounts by part of the email through the admin API

- **Given** accounts with different email addresses
- **When** an admin asks the admin API for accounts whose email contains at least 3 given characters, in any
  letter case
- **Then** only accounts whose email contains that text are returned

### AC7 — An admin edits a member's name

- **Given** an active member
- **When** an admin saves a new first and last name
- **Then** the account shows the new name right away

### AC8 — A partial edit keeps the other fields

- **Given** a member with a first and last name
- **When** an admin changes only the phone number
- **Then** the account shows the new phone number and the same first and last name

### AC9 — Deleting asks for confirmation

- **Given** an admin on the accounts page
- **When** the admin clicks "Delete" on a member and cancels the confirmation
- **Then** nothing changes and the member is still listed with the same status

### AC10 — A deleted account is kept but cannot sign in

- **Given** a member
- **When** an admin deletes the account
- **Then** it stays in the list with status "deleted"
- **And** the member can no longer sign in

### AC11 — Deleting twice is audited once

- **Given** a deleted account
- **When** an admin deletes it again
- **Then** the request succeeds and shows the account as deleted
- **And** the audit log holds a single deletion for it

### AC12 — Every real change is audited with its admin

- **Given** a signed-in admin
- **When** the admin changes an account (FR-9)
- **Then** the audit log shows the action, the account, the admin and the fields sent

### AC13 — A lost audit does not fail the change

- **Given** the audit log cannot be reached
- **When** an admin deletes an account
- **Then** the deletion succeeds and the account shows as deleted

### AC14 — Members are sent away from backoffice pages

- **Given** a signed-in member without the admin role
- **When** the member opens a backoffice page
- **Then** they are sent to their own account page

### AC15 — The admin API refuses a member

- **Given** a signed-in member without the admin role
- **When** the member calls an admin action on accounts (list, create, edit, change status, delete)
- **Then** the request is refused as not allowed

### AC16 — Visitors are sent to sign in

- **Given** a visitor who is not signed in
- **When** they open a backoffice page
- **Then** they are sent to the sign-in page

## Requirements

- **FR-1** If the predefined admin's email, username and password are all configured, the account service
  must create that account with the admin role at startup through normal registration; otherwise it must
  create nothing.
- **FR-2** The predefined admin must be created at most once; a configured password change later has no
  effect.
- **FR-3** If the predefined admin's email or username is taken, startup must log it and continue; any other
  creation error must stop startup.
- **FR-4** Only admins may list, read, edit or delete other accounts.
- **FR-5** The list must be newest first, page by page without skips or repeats (20 per page by default,
  at most 100), and filterable by status and by email substring (3–100 characters, case-insensitive).
- **FR-6** An admin edit may change first name, last name and phone number only; fields not sent keep their
  value; any other field is refused.
- **FR-7** Delete must be a soft delete: status "deleted", sign-in blocked, history kept.
- **FR-8** Deleting a deleted account must succeed without a change and without an audit entry.
- **FR-9** Every real edit and delete must send an audit entry with the admin, the action, the account and
  the fields sent.
- **FR-10** A failed audit send must be logged and must not fail the change.
- **FR-11** The accounts page must ask for confirmation before a delete and must show a changed row at once,
  without waiting for the list to catch up.

## Success criteria

- A fresh environment with the admin settings filled in has a working backoffice sign-in on first start.
- An admin can find any account on the accounts page by status and reach it with "Load more" alone.
- Every real edit and delete made in the backoffice appears in the audit log with its admin, unless the audit
  send failed (then the failure is in the logs).
- No member can see or use any admin action.

## Out of scope

- Changing roles of an existing account.
- Rotating the predefined admin's password or auditing its creation ([plan](plan.md#risks-and-follow-ups)).
- Stopping an admin from suspending or deleting themselves or the last admin ([backlog](../../backlog.md)).
- An email search box and a role picker on the accounts page (the admin API supports both, see AC6; the page
  filters by status and creates members only).
- Undeleting an account.

## Open questions

None.
