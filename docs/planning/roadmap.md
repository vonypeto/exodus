# Roadmap

Every feature in priority order. Each links to its folder in [`features/`](features/): the spec
(acceptance criteria), the plan (approach, tests, tasks) and the design (diagrams, contracts). Change the
status here and in the feature's `spec.md` in the same pull request.

## Product features

| # | Feature | Outcome | Status |
|---|---|---|---|
| 001 | [Member registration](features/001-member-registration/spec.md) | Visitors register and admins create members; they can sign in right after | in progress |
| 002 | [Sign-in and sessions](features/002-sign-in-and-sessions/spec.md) | Members sign in, stay signed in safely and sign out | in progress |
| 003 | [Account profile and status](features/003-account-profile-and-status/spec.md) | Members manage their profile; a suspension takes effect everywhere | in progress |
| 004 | [Backoffice account management](features/004-backoffice-account-management/spec.md) | A predefined admin, and backoffice pages to find, edit and delete accounts | in progress |
| 005 | [Reports and audit log](features/005-reports-and-audit-log/spec.md) | Admins see account totals, registrations per day and who changed what | in progress |
| 006 | [Feature flags](features/006-feature-flags/spec.md) | Parts of the app are switched on per environment without a new build | in progress |

## Platform features

| # | Feature | Outcome | Status |
|---|---|---|---|
| 007 | [Repository filtering and pagination](features/007-repository-filtering-and-pagination/spec.md) | One query API that behaves the same on every database and stays fast at millions of rows | in progress |
| 008 | [Integration test coverage](features/008-integration-test-coverage/spec.md) | Every endpoint, consumer and projection has an integration test | in progress |
| 009 | [Platform upgrade](features/009-platform-upgrade/spec.md) | Supported dependency versions, no deprecated APIs | in progress |
| 010 | [Deployment and environments](features/010-deployment-and-environments/spec.md) | One image deployed the same way to development, staging and production | in progress |
| 011 | [Observability](features/011-observability/spec.md) | Operators see request logs, health, lag metrics and alerts | planned |
| 012 | [Reliable async events](features/012-reliable-async-events/spec.md) | No event or audit entry is lost when a service crashes | planned |

How the system fits together: [architecture/overview.md](../architecture/overview.md).
