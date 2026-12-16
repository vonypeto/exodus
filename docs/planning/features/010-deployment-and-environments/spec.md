# 010 — Deployment and environments: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Developers and operators need to run the whole system the same way on a laptop, on a throw-away test
cluster and in development, staging and production, with one versioned build moving between them. Without
that, "works on my machine" bugs reach production, releases are not traceable, and every environment is
set up by hand. The packaging, local stack, test cluster and release flow exist; automatic checks on every
change and a real cloud deployment are not switched on yet.

## Users and stories

- **As a** developer **I want** one command to run the full system, or one service with what it needs,
  **so that** I can test changes end to end before opening a pull request.
- **As an** operator **I want** each environment chosen at deploy time from one package per service **so
  that** environments differ only in what is declared to differ.
- **As a** release manager **I want** one version number per release, deployed unchanged to staging and then
  production, **so that** I know exactly what runs where and can roll back.
- **As a** reviewer **I want** every pull request checked automatically **so that** a red check blocks the
  merge.

## Acceptance criteria

### AC1 — The full system starts locally with one command

- **Given** a machine with a container runtime and no services running
- **When** a developer starts the full local stack
- **Then** schema migrations finish before any service starts
- **And** every workload reports healthy and the web app answers

### AC2 — Local ports are reachable only from the same machine

- **Given** the local stack running on a shared host
- **When** another machine connects to one of its published ports
- **Then** the connection is refused

### AC3 — One service starts alone with what it needs

- **Given** no services running
- **When** a developer starts a single service's local profile
- **Then** that service's workloads, the infrastructure and the migrations start
- **And** no other service starts

### AC4 — The smoke test proves a new member can sign in

- **Given** the system running locally or on the test cluster
- **When** the smoke test runs
- **Then** it registers a member and signs them in once the sign-in side has the account

### AC5 — The smoke test proves session renewal and reuse detection

- **Given** the system running and a member signed in by the smoke test
- **When** the smoke test renews the session and then presents the old refresh token again
- **Then** the renewal succeeds and the old refresh token is refused

### AC6 — The smoke test proves the admin actions are audited

- **Given** the system running with the report service, and the predefined admin password known
- **When** the smoke test creates, updates and deletes an account as the admin
- **Then** each change succeeds and appears in the audit log

### AC7 — The smoke test proves the web app forwards API calls

- **Given** the system running with the web app
- **When** the smoke test calls the account and sign-in APIs through the web app's address
- **Then** both answer as they do when called directly

### AC8 — A test cluster is deployed with one command

- **Given** a single-node test cluster
- **When** an operator runs the test deploy
- **Then** infrastructure, generated secrets, migrations and every service are deployed and the smoke test
  passes

### AC9 — A test deploy is removed with one command

- **Given** a test cluster with the test deploy running
- **When** an operator runs the test delete
- **Then** the infrastructure, secrets, data and services of the test deploy are all removed

### AC10 — The environment is chosen at deploy time

- **Given** one service package
- **When** it is deployed as staging
- **Then** it runs with staging's settings: autoscaling between 2 and 4 instances

### AC11 — Migrations always run before a service rollout

- **Given** a deploy of any service to an environment
- **When** the deploy runs
- **Then** the migration job completes before the service is rolled out
- **And** a failed migration stops the deploy and leaves the previous release running

### AC12 — A release carries one version from build to production

- **Given** the last release is 0.1.0
- **When** a release with a patch bump runs
- **Then** version 0.1.1 is tagged and published, images tagged 0.1.1 are deployed to staging
- **And** production gets the same images only after an approval

### AC13 — An environment can be rolled back to an earlier release

- **Given** production runs 0.1.1
- **When** an operator deploys released version 0.1.0 to production
- **Then** production runs the 0.1.0 images

### AC14 — A red check blocks a merge

- **Given** a pull request whose tests fail
- **When** the automatic checks run
- **Then** the checks report failure and the pull request cannot be merged

### AC15 — A suspension is enforced end to end

- **Given** the full system running and a registered member who can sign in
- **When** an admin suspends the member
- **Then** within 5 seconds the member's sign-in fails and the account list shows them as suspended

## Requirements

- **FR-1** One build definition must produce every service image, the web image and the migration image.
- **FR-2** Databases, message broker and cache must run outside the service packages in every real
  environment; packages only receive connection addresses as secrets.
- **FR-3** Secrets must never be committed; the test cluster generates its own.
- **FR-4** Each service package must hold one workload per process mode with its own health check.
- **FR-5** Development builds must carry `<release version>-dev.<run number>`; releases follow semantic
  versioning.
- **FR-6** The smoke test must never run against production (it creates accounts).
- **FR-7** Automatic triggers, release publishing and cloud steps stay off until switched on deliberately.
- **FR-8** Development runs one instance per workload without autoscaling; staging autoscales between 2 and
  4; production uses the package defaults with autoscaling and a disruption budget.

## Success criteria

- A new developer has the full system running locally with one command.
- Every environment runs an image whose tag equals a released or development version.
- A rollback to the previous release takes one manual run.

## Out of scope

- Multi-region and autoscaling policies beyond CPU.
- Running databases, broker or cache inside the service packages.
- Choosing a cloud provider (an AWS example exists; see plan).

## Open questions

- `[NEEDS CLARIFICATION: which cloud and registry for the first real deployment?]`
- `[NEEDS CLARIFICATION: should the automatic checks also run the PostgreSQL suites?]`
