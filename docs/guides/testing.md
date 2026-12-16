# Testing

```bash
pnpm test                       # everything (no Docker needed)
pnpm test apps/auth             # one project
pnpm test path/to/file.spec.ts  # one file
pnpm test:postgres              # with --experimental-vm-modules (PGlite), when Postgres tests are enabled
RUN_INFRA_TESTS=1 pnpm test packages/async-event-module   # needs `pnpm infra:up` (Kafka + Redis)
```

## Layers

| Layer | Where | Uses | Example |
|---|---|---|---|
| Unit (pure rules) | `*.spec.ts` next to code | nothing | `account.aggregate.spec.ts`, `password-hasher.spec.ts` |
| Unit (use cases) | `*.service.spec.ts` | `InMemoryRepository`, fakes | `auth.service.spec.ts` |
| Contract | `packages/*/src/libs/*.repository.spec.ts` | real DB per implementation | `describeRepositoryContract(...)` |
| Integration (HTTP) | `apps/<svc>/test/*.integration.spec.ts` | Nest app + supertest + mongodb-memory-server | `auth.mongo.integration.spec.ts` |
| Migrations | `apps/migration/test/` | real mongod / PGlite | `mongo-migrations.integration.spec.ts` |
| Infrastructure | `packages/async-event-module/tests` | Kafka + Redis via Docker | opt-in with `RUN_INFRA_TESTS=1` |

## Conventions

- Arrange / act / assert; one behaviour per test; descriptive names ("refresh rotates the token; reusing the
  old one revokes the whole family").
- Use cheap crypto parameters in tests (`new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 })`).
- Fakes implement the same interface as production (`FakeAccountClient implements AccountClient`).
- PostgreSQL tests are `describe.skip` with the PGlite fixture commented out while MongoDB is the active
  database — uncomment when switching (see `database-switching.md`).
- Every repository implementation must pass `packages/repository/src/testing/repository.contract.ts`.
