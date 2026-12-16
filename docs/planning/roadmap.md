# Roadmap

Priority order, top first. Each epic links to its file with stories, acceptance criteria and technical
analysis. Update the status here and in the epic in the same change.

| Epic | Outcome | Status |
|---|---|---|
| [EPIC-001](epics/EPIC-001-identity-and-accounts.md) | Members register, sign in and manage their account; admins manage account status | done |
| [EPIC-002](epics/EPIC-002-repository-filtering-and-scale.md) | One repository API (filters, cursor pages) that behaves the same on MongoDB and PostgreSQL and scales to millions of rows | done |
| [EPIC-003](epics/EPIC-003-integration-test-coverage.md) | Every HTTP endpoint, async-event consumer and projection has an integration test | in progress |
| [EPIC-004](epics/EPIC-004-platform-upgrade.md) | Current, supported dependencies with no deprecated APIs or packages | in progress |
| [EPIC-005](epics/EPIC-005-production-readiness.md) | The stack runs end to end in containers with CI, metrics and alerts | planned |

## System at a glance

```mermaid
flowchart LR
    U["Client apps"] -->|HTTPS + JWT| AUTH["auth service<br/>register, login, tokens, JWKS"]
    U -->|HTTPS + JWT| ACC["account service<br/>accounts API"]
    AUTH -->|MemberRegistered| K
    K -->|MemberRegistered| ACCC["account async-event consumer"] --> ES
    ACC -->|events| ES[("Event store<br/>MongoDB")]
    ES -->|Arque stream| K{{"Kafka / Redpanda"}}
    K --> PROJ["account projection"] --> RM[("Account read model")]
    ACC -->|async events| K
    K -->|AccountStatusChanged| AUTHC["auth async-event consumer"]
    AUTH --- R[("Redis<br/>throttling, locks")]
    AUTH --- ADB[("Auth DB<br/>credentials, sessions")]
```

Full C4 views: [architecture/overview.md](../architecture/overview.md).
