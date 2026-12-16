# 009 — Platform upgrade: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Teams that start from this boilerplate inherit its runtime and libraries. Unsupported versions stop getting
security fixes, and deprecated APIs break on the next upgrade, so every project built on it would pay that
cost later. The platform must run on supported versions only, with no deprecated APIs or packages, and
without changing behaviour.

## Users and stories

- **As a** service developer **I want** current, supported dependencies **so that** I get security fixes and
  can use current documentation.
- **As a** maintainer **I want** each library held back to have a written reason and an exit condition
  **so that** pins do not become permanent by accident.
- **As an** operator **I want** one runtime version everywhere (laptop, CI, images) **so that** what was
  tested is what runs.

## Acceptance criteria

### AC1 — One runtime version everywhere

- **Given** the repository
- **When** the runtime version is read from the local version file, the package manifest and the container
  image
- **Then** all three name the same long-term-support major version

### AC2 — Each library is installed in one version

- **Given** a fresh install from the lockfile
- **When** the installed libraries are listed
- **Then** each third-party library appears in one version only
- **And** internal packages declare no dependencies of their own

### AC3 — An upgrade keeps every check green

- **Given** one upgrade family applied
- **When** type checks, lint, all test suites and a start of each built service run
- **Then** all of them pass and the smoke test passes unchanged

### AC4 — No deprecated direct dependencies

- **Given** the repository's lockfile
- **When** a developer installs fresh from it
- **Then** the fresh install from the lockfile reports no deprecated direct dependencies

### AC5 — No code uses a deprecated API

- **Given** the source of every app and package
- **When** it is checked for deprecated API usage
- **Then** no usage is reported

## Requirements

- **FR-1** Upgrades must be applied one family at a time and verified before the next.
- **FR-2** A library kept below its latest major must be listed with the reason and what would unblock it.
- **FR-3** The package manager version must be pinned.
- **FR-4** Unmaintained libraries must be replaced with maintained ones.
- **FR-5** An upgrade must not change the output of anything persisted or routed (hashes, ids, event
  formats).

## Success criteria

- 0 deprecated APIs in use and 0 deprecated direct dependencies.
- Every held-back library has a reason and an unblock condition.
- All test suites green after each upgrade family.

## Out of scope

- Behaviour changes and new features.
- Moving the type checker to a native compiler before it is stable for the tooling used.

## Open questions

- `[NEEDS CLARIFICATION: which tool or check proves AC5 (editor diagnostics, a lint rule, or a script)?]`
- `[NEEDS CLARIFICATION: should exact pins without a recorded reason (see plan) stay exact or move to
  ranges?]`
