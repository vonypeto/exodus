# 008 — Integration test coverage: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Unit tests prove rules, not wiring: a missing guard, a wrong validation pipe or a broken module only shows
when the real service starts. Developers need every kind of request, event consumer and projection exercised
through the real service module, on any laptop and in CI, without starting shared infrastructure, and
with tests that never see each other's data.

## Users and stories

- **As a** service developer **I want** a ready-made test setup per entry point **so that** a test for a new
  request is a few lines and runs without containers.
- **As a** reviewer **I want** every kind of request, consumer and projection to have a test through the real
  module **so that** wiring mistakes fail before merge.
- **As a** frontend developer **I want** the web app's sign-in, guard and API client covered **so that**
  session handling cannot silently break.

## Acceptance criteria

### AC1 — The integration suite runs without external infrastructure

- **Given** a machine with no message broker, cache or database running
- **When** a developer runs the test suite
- **Then** every service integration test starts the real service module and passes

### AC2 — Tests never see each other's data

- **Given** several tests in one file that run concurrently and create data with the same shape
- **When** each test reads back what it created
- **Then** each test sees only its own data

### AC3 — Only external connections are replaced, and their calls can be checked

- **Given** an entry point that publishes events, uses a cache or verifies tokens against the sign-in
  service
- **When** its test setup starts
- **Then** only those outside connections are replaced
- **And** the test can assert which events were published

### AC4 — Every kind of request has an integration test

- **Given** every kind of request the auth, account and report services accept
- **When** the suite runs
- **Then** each one is sent at least once through the real request handling (input checks, access checks,
  error replies)

### AC5 — Every event consumer and projection handler has a test

- **Given** the event consumers and projection handlers of each service
- **When** the suite runs
- **Then** each one is exercised, including a repeated delivery of the same event

### AC6 — The web tests check the sign-in form's validation

- **Given** the web sign-in form submitted empty
- **When** the web tests run
- **Then** a test fails if the form sends the request or shows no field message

### AC7 — The web tests check the admin guard's redirects

- **Given** a backoffice page opened by a signed-out visitor, a member, or an admin with the page's flag off
- **When** the web tests run
- **Then** a test fails if any of them is not redirected

### AC8 — The web tests check that parallel requests share one token renewal

- **Given** several requests refused at once because the access token expired
- **When** the web tests run
- **Then** a test fails if the app renews the session more than once

### AC9 — The web tests check sign-out on a failed renewal

- **Given** a request refused and a renewal that fails
- **When** the web tests run
- **Then** a test fails if the app keeps the session

## Requirements

- **FR-1** Each service entry point must have one shared test setup that starts its real module.
- **FR-2** Each test must get its own fresh database.
- **FR-3** Tests must replace only the message broker, cache and remote key-set connections.
- **FR-4** A test that passes only after a retry must print the first failure.
- **FR-5** Validation runs must be able to turn retries off.

## Success criteria

- 100% of the kinds of request, event consumers and projection handlers have at least one integration test.
- The full suite runs on a laptop with no containers.
- Zero tests depend on another test's data or order.

## Out of scope

- End-to-end tests against a real broker and cache ([010](../010-deployment-and-environments/spec.md)).
- Load and performance tests.

## Open questions

- `[NEEDS CLARIFICATION: should the account and report projection tests start the real projection module,
  like auth's, or is calling the handlers directly enough?]`
- `[NEEDS CLARIFICATION: which web pages (register, account, backoffice) need tests before this is done?]`
