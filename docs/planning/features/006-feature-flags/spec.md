# 006 — Feature flags: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Unfinished or not-yet-approved features (the backoffice pages) must be visible in development but hidden in
staging and production until switched on. Building a separate web app per environment would mean that what
was tested is not what is shipped.

## Users and stories

- **As an** operator **I want** to switch a feature on or off per environment with one setting **so that**
  I can release it without a new build.
- **As a** developer **I want** one simple check in the web app and in the services **so that** I can put
  new work behind a flag.

## Acceptance criteria

### AC1 — Flags are one comma-separated list

- **Given** the flag setting is " admin-accounts, ,beta "
- **When** the web app loads
- **Then** exactly the flags "admin-accounts" and "beta" are on

### AC2 — No setting means every flag is off

- **Given** the flag setting is empty or missing
- **When** the web app loads
- **Then** every flag is off

### AC3 — One build serves every environment

- **Given** the same web build runs in two environments with different flag settings
- **When** a user opens the app in each
- **Then** each one reports its own environment's flags

### AC4 — A flag that is on shows its page

- **Given** "admin-accounts" is on and an admin is signed in
- **When** the admin opens the accounts page
- **Then** the page opens and the navigation shows its link

### AC5 — A flag that is off hides the link

- **Given** "admin-reports" is off and an admin is signed in
- **When** any page is shown
- **Then** the navigation has no link to the reports page

### AC6 — A flag that is off blocks the page

- **Given** "admin-accounts" is off and an admin is signed in
- **When** the admin opens the accounts page by its address
- **Then** they are sent to their own account page

### AC7 — Missing settings do not break the app

- **Given** the web app's runtime settings cannot be fetched
- **When** a user opens the app
- **Then** the app works with every flag off

### AC8 — A service checks a flag

- **Given** a service whose flag setting is "admin-accounts, beta"
- **When** it checks "beta" and "admin"
- **Then** "beta" is on and "admin" is off

### AC9 — A service with no setting has every flag off

- **Given** a service with no flag setting
- **When** it checks any flag
- **Then** the flag is off

## Requirements

- **FR-1** Flags must come from one setting: a comma-separated list of names; spaces around names and empty
  entries are ignored; a name must match exactly.
- **FR-2** An empty or missing setting must mean every flag is off.
- **FR-3** The web app must read its flags when it loads, from its environment, not from its build.
- **FR-4** A backoffice page whose flag is off must be hidden from the navigation. A signed-in user who opens it
  directly must be sent to their account page; a signed-out visitor goes to sign-in.
- **FR-5** The services must offer the same check with the same format.
- **FR-6** Flags are on in development by default and off in staging and production until switched on.

## Success criteria

- Switching a feature on in an environment needs only a setting change and a restart of the web app.
- The same web build is deployed to development, staging and production.

## Out of scope

- Per-user, percentage or time-based flags; a flag admin screen.
- Changing a flag without restarting the web app.
- Hiding the service side of a feature: a flag hides pages only (see the plan's risks).

## Open questions

None.
