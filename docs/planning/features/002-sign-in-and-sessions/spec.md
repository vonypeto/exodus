# 002 — Sign-in and sessions: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Members must prove who they are once and then use every part of the product without typing their password
again. Password guessing and stolen tokens must do as little damage as possible, and every service must be able to
check who is calling without being able to create identities itself.

## Users and stories

- **As a** member **I want** to sign in with my email or my username **so that** I don't need to remember which
  one I registered with.
- **As a** member **I want** to stay signed in while I use the app, also after a page reload, **so that** I'm not
  asked for my password every few minutes.
- **As a** member **I want** to sign out **so that** nobody using this browser after me can act as me.
- **As a** member **I want** password guessing on my account slowed down and stolen sessions cut off **so that**
  my account stays safe.
- **As a** service **I want** to check a caller's identity and roles myself **so that** I don't depend on the
  sign-in service for every request.

## Acceptance criteria

### AC1 — Sign in with email or username, in any letter case

- **Given** an active member with an email and a username
- **When** they sign in with either one, in any letter case, and the right password
- **Then** they are signed in and get an access token and a refresh token

### AC2 — A wrong password is refused

- **Given** a registered member
- **When** they sign in with a wrong password
- **Then** they are told the credentials are invalid

### AC3 — Repeated failures lock the email or username for a while

- **Given** 5 failed sign-ins for the same email or username within 15 minutes
- **When** someone signs in with it again, even with the right password
- **Then** they are told to try later and how many seconds to wait

### AC4 — Renewing a session replaces the refresh token

- **Given** a signed-in member
- **When** their app renews the session with the refresh token
- **Then** it gets a new access token and a different refresh token

### AC5 — Reusing an old refresh token ends the session

- **Given** a member's session was renewed once
- **When** the earlier refresh token is presented again
- **Then** it is refused
- **And** the newer refresh token stops working too

### AC6 — Only one of two simultaneous renewals succeeds

- **Given** a signed-in member
- **When** two renewals with the same refresh token arrive at the same time
- **Then** only one gets new tokens and the other is refused

### AC7 — Signing out ends the session

- **Given** a signed-in member
- **When** they sign out
- **Then** their refresh token no longer works

### AC8 — A member sees who they are signed in as

- **Given** a signed-in member
- **When** they ask who they are signed in as
- **Then** they see their id, email, username, roles and status, and no password data

### AC9 — A refresh token is not an access token

- **Given** a signed-in member
- **When** a request presents their refresh token in place of the access token
- **Then** the request is refused as not signed in

### AC10 — Services can fetch the public signing key

- **Given** the sign-in service is running
- **When** another service fetches its published keys
- **Then** it gets one public signing key and no private key material

### AC11 — The web sign-in form needs both fields

- **Given** the web sign-in page
- **When** the member submits it empty
- **Then** each field says what to enter and nothing is sent

### AC12 — The web sign-in page shows why sign-in failed

- **Given** the web sign-in page with an email or username and a password filled in
- **When** the sign-in is refused
- **Then** the page shows the reason it was given

### AC13 — The web app renews an expired access token once

- **Given** a member in the web app whose access token has expired
- **When** several requests are refused as not signed in at the same time
- **Then** the app renews the session once and retries them with the new token

### AC14 — The web app signs out when renewal fails

- **Given** a member in the web app whose refresh token no longer works
- **When** a request is refused and the renewal is refused too
- **Then** the app forgets the session and opens the sign-in page, saying the session has ended (or that the
  account is disabled, when that is why)

### AC15 — Signing out in the web app

- **Given** a signed-in member in the web app
- **When** they press Sign out
- **Then** their session ends and they see the sign-in page

## Requirements

- **FR-1** Members sign in with their email or username and password; both are matched ignoring letter case and
  surrounding spaces.
- **FR-2** A wrong password and an unknown email or username get the same answer and take about the same time.
- **FR-3** After 5 failed attempts for one email or username within 15 minutes, every attempt for it is refused
  until that window ends; the answer says how long to wait. A successful sign-in clears the count.
- **FR-4** A suspended, inactive or deleted account cannot sign in ([003](../003-account-profile-and-status/spec.md));
  this is told only after the right password.
- **FR-5** An access token is valid for 15 minutes, a refresh token for 7 days.
- **FR-6** Each renewal replaces the refresh token, so a refresh token works once.
- **FR-7** Presenting a used or revoked refresh token ends every session that came from the same sign-in.
- **FR-8** Renewal is refused once the refresh token has expired or the account is no longer active.
- **FR-9** Signing out ends that session only; access tokens already issued keep working until they expire.
- **FR-10** Any service can check an access token with the published public key; only the sign-in service can
  issue one. A refresh token is never accepted as an access token.
- **FR-11** Stored password hashes made with other settings than the current ones are re-made with the current
  settings at the next successful sign-in.
- **FR-12** The web app keeps the session for the browser tab: it survives a reload, not a closed tab.
- **FR-13** After signing in on the web, members land on their account page and admins on the backoffice (when it
  is switched on for them).

## Success criteria

- A password guesser gets at most 5 tries per email or username every 15 minutes.
- A signed-out session, or a session whose refresh token was reused, can never be renewed again.
- An access token works for at most 15 minutes after sign-out.
- A member who keeps using the web app in an open tab is not asked for their password again.

## Out of scope

- Password reset, MFA, social sign-in, a list of active devices, "sign out everywhere".
- Ending access tokens before they expire ([ADR 0004](../../../adr/0004-es256-jwt-with-jwks.md)).
- Keeping tokens out of reach of scripts running in the page ([backlog](../../backlog.md)).
- Suspension and reactivation: [003](../003-account-profile-and-status/spec.md).

## Open questions

None.
