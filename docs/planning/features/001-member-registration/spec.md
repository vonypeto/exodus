# 001 — Member registration: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Visitors need an account before they can use the product, and admins need to add members (staff, other admins)
themselves. Both must go through one safe path: no duplicate emails or usernames, no readable passwords
anywhere, and the new member must be able to sign in straight away.

## Users and stories

- **As a** visitor **I want** to register with my email, a username and a password **so that** I can sign in.
- **As an** admin **I want** to create a member, optionally with roles **so that** I can onboard staff and
  other admins.
- **As a** member **I want** my email and username to be mine alone **so that** nobody else can sign in as me.
- **As the** product team **we want** a welcome step after every new account **so that** new members are greeted.
- **As an** auditor **I want** every account creation recorded with who did it **so that** I can trace accounts.

## Acceptance criteria

### AC1 — A visitor registers

- **Given** an email and a username nobody uses
- **When** a visitor registers with them and a valid password
- **Then** they are told the account was created, as an active member
- **And** the reply shows their email and username but no password data

### AC2 — A taken email is refused in any letter case

- **Given** a member registered as `ada@example.com`
- **When** a visitor registers with `ADA@EXAMPLE.COM`
- **Then** they are told the email or username is already taken

### AC3 — A taken username is refused and the new email stays free

- **Given** a member registered with the username `ada`
- **When** a visitor registers with `ada` and an unused email
- **Then** they are told the email or username is already taken
- **And** that unused email can still be registered

### AC4 — A registration that failed can be retried

- **Given** a registration failed before the account was saved
- **When** the visitor registers again with the same email and username
- **Then** the email and username are not reported as taken

### AC5 — Input that breaks the field rules is refused

- **Given** an email, username or password that breaks the field rules (FR-3)
- **When** a visitor registers with it
- **Then** they are told the input is invalid and no account is created

### AC6 — Visitors cannot give themselves roles

- **Given** a visitor on the public registration
- **When** they register and ask for the admin role
- **Then** they are told the input is invalid and no account is created

### AC7 — An admin creates a member with roles

- **Given** a signed-in admin
- **When** they create a member with the roles member and admin
- **Then** they are told the account was created with exactly those roles

### AC8 — Only admins can create members for others

- **Given** a signed-in member who is not an admin, or a caller who is not signed in
- **When** they try to create a member through the admin path
- **Then** they are refused (not allowed, or not signed in)

### AC9 — The new member can sign in

- **Given** a member registered a moment ago and the sign-in side has processed the new account
- **When** the member signs in with their password
- **Then** they are signed in

### AC10 — A failed welcome step does not fail registration

- **Given** the welcome step cannot be started
- **When** a visitor registers
- **Then** they are still told the account was created

### AC11 — The welcome step runs for the new account

Placeholder: today the welcome step only writes a log line.

- **Given** an account was just created
- **When** the welcome notice for it is handled
- **Then** the service log shows that the welcome step started for that account

### AC12 — Creation is audited

- **Given** a signed-in admin
- **When** they create a member
- **Then** the audit log gets an entry naming the admin, the new account, its email, username and roles

### AC13 — The web app registers and signs in

- **Given** a visitor on the web registration page
- **When** they submit a valid, unused email, username and password
- **Then** they land on their account page, signed in, without entering the password again

## Requirements

- **FR-1** Anyone can register without being signed in; registration never signs the member in by itself.
- **FR-2** Only admins can create members through the admin path, and only they can set roles. When no roles
  are sent, and always on public registration, the member gets the member role only. An admin who sends an
  empty roles list creates an account with no roles ([plan](plan.md#risks-and-follow-ups)).
- **FR-3** Email: a valid address of at most 254 characters. Username: 3–32 letters, digits, `_`, `.` or `-`.
  Password: 12–128 characters, no composition rules.
- **FR-4** Email and username are trimmed and stored in lower case; each belongs to one account only, in any
  letter case, also when two people register at the same moment, and also after the account is deleted
  ([plan](plan.md#risks-and-follow-ups)).
- **FR-5** If an account could not be saved, its email and username are freed again; if it was saved, they stay
  taken.
- **FR-6** The password is kept only as a slow, salted hash; it never appears in a reply, a log or a record in
  readable form.
- **FR-7** A new member can sign in once the sign-in side has processed the account; until then sign-in fails as
  invalid credentials. Processing the same account twice has no effect.
- **FR-8** Every new account triggers the welcome step once; failing to trigger it never fails the registration.
- **FR-9** Every creation is recorded in the audit log with the actor (none for self-registration, otherwise the
  admin), the account and its email, username and roles; failing to record it never fails the registration.
- **FR-10** The web registration page checks the same field rules before sending, then signs the visitor in,
  retrying for a few seconds while the account is processed, and opens their account page.

## Success criteria

- No two accounts ever share an email or username, in any letter case.
- In normal operation the web app signs a new member in within 5 seconds of registering, with no extra step.
- No readable password exists anywhere after the registration request has been handled.
- A welcome or audit failure never turns a successful registration into an error.

## Out of scope

- Email verification, password reset, MFA, social sign-in.
- A limit on registrations per visitor ([plan](plan.md#risks-and-follow-ups)).
- The predefined admin and the backoffice pages: [004](../004-backoffice-account-management/spec.md).
- Reading the audit log: [005](../005-reports-and-audit-log/spec.md).
- Guaranteed delivery of the welcome and audit notices: [012](../012-reliable-async-events/spec.md).

## Open questions

None.
