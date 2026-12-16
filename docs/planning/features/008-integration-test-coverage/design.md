# 008 — Integration test coverage: design

- **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Updated:** 2026-12-16

## Architecture

What a fixture replaces and what stays real.

```mermaid
flowchart LR
    S["spec.ts<br/>(test.concurrent)"] --> F["tests/entry-app/fixture.ts<br/>setupFixture()"]
    F --> M["Real entry module<br/>(AppModule, AsyncEventModule)"]
    F -->|"override ConfigService"| M
    subgraph Real["Real (in process)"]
        M --> P["pipes, guards, AllExceptionsFilter"]
        M --> R["repositories + Arque event store"]
    end
    R --> DB[("In-memory MongoDB replica set<br/>one per worker, random DB per fixture")]
    subgraph Mocked["@exodus/testing mocks"]
        K["arqueMocks / asyncEventDispatcherMocks /<br/>asyncEventConsumerMocks (Kafka)"]
        RD["redisMocks"]
        J["createTestAccessTokens (JWKS + ES256 signer)"]
    end
    M -.-> K
    M -.-> RD
    M -.-> J
```

## Flows

```mermaid
sequenceDiagram
    participant T as Spec (test.concurrent)
    participant F as setupFixture()
    participant M as Nest app (real module)
    participant DB as In-memory MongoDB
    T->>F: setupFixture({ mocks })
    F->>DB: uri() for a fresh random database
    F->>M: compile with ConfigService + Kafka/Redis/JWKS overrides, listen
    F-->>T: { module, request, dispatch, signAccessToken, teardown }
    T->>M: POST /accounts/register (supertest)
    M->>DB: event store + read model writes
    M-->>T: 201 { id, … }
    T->>T: assert body, DB state, dispatch calls
    T->>F: teardown() in finally
```

Async events: the spec calls the consumer service directly (`module.get(Service).handle…(event)`), as Kafka
would.

## Contracts

Fixtures (`apps/<svc>/tests/<entry-app>/fixture.ts`, `setupFixture()`), spec layout, commands and test
settings: [testing.md](../../../guides/testing.md).

## UI

None: no user interface.

## Data model

None.
