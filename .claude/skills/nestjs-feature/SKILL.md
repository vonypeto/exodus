---
name: nestjs-feature
description: Add a new feature module to an Exodus service using the repository pattern with separate, identical MongoDB and PostgreSQL implementations, Symbol tokens, command and query services, domain errors, DTOs, a controller and integration tests with a `setupFixture()` per entry app. Use when asked to add an entity, endpoint, CRUD resource or new feature folder to apps/account, apps/auth or a new service.
---

# Add a feature (repository pattern, MongoDB active / PostgreSQL ready)

Work in `apps/<service>/src/features/<feature>/`. Copy the shape of `apps/account/src/features/account`
(event-sourced) or `apps/auth/src/features/credential` (plain CRUD):

```
features/<feature>/
  <feature>.service.ts                   commands (writes)
  <feature>-query.service.ts             reads (lists use connection())
  <feature>.module.ts                    wiring (Mongo active, Postgres commented)
  libs/tokens.ts                         DI Symbol tokens
  libs/config.ts                         options types, defaults, config keys, *FromConfig()
  repositories/
    <feature>.repository.ts              entity type + Repository<Thing> interface
    mongodb/<feature>.mongodb.repository.ts
    postgresql/<feature>.postgresql.repository.ts
```

## Steps

1. **Entity + contract** — in `repositories/<feature>.repository.ts`:
   `export type Thing = Entity & { ... }` and `export type ThingRepository = Repository<Thing>;`.
   Use `Date`/`ObjectId`, never strings for ids. Input types for the feature live here too.
2. **MongoDB** — `repositories/mongodb/<feature>.mongodb.repository.ts`:
   ```ts
   export function ThingMongoRepositoryFactory(connection: Connection): ThingRepository {
     return new MongooseRepository<Thing>({ connection, name: 'Thing', collection: 'things',
       objectIdFields: ['owner'], fields: { ... },
       indexes: [[{ owner: 1, _id: -1 }]],          // one index per query shape; cursor field last
       // readPreference: 'secondaryPreferred',      // read models only (tolerate lag)
     });
   }
   ```
3. **PostgreSQL** — Drizzle `pgTable` whose TS keys equal the entity fields (snake_case columns, ids as
   `text COLLATE "C"`), then `new DrizzleRepository<Thing>({ db, table, objectIdFields: ['owner'] })`.
4. **Migrations** — `database-migration` skill: Mongo indexes and the Postgres table + indexes.
5. **Tokens / config** — `libs/tokens.ts`: `export const ThingTokens = { Repository: Symbol('ThingRepository') }`;
   anything read from `ConfigService` goes through a `thingSettingsFromConfig(config)` in `libs/config.ts`.
6. **Errors** — `packages/common/src/errors/<domain>.ts` (export it from `errors/index.ts`):
   `class ThingNotFoundError extends DomainError { constructor() {
   super(DomainErrorKind.NotFound, 'THING_NOT_FOUND', 'thing not found'); } }`. Never `HttpException`
   in features; the global `AllExceptionsFilter` maps kinds to status codes.
7. **Services** — `@Inject(ThingTokens.Repository) private readonly things: ThingRepository` with
   `import type { ThingRepository }`. Queries use the repository filter vocabulary (`equal`, `in`, `greaterThan`, …) and
   `this.things.connection(filter, { first, after })` for lists (never `skip` on large tables).
   Services never dispatch async events; return whether state changed instead.
8. **Module** — Mongo provider active, Postgres provider commented right below:
   ```ts
   { provide: ThingTokens.Repository, useFactory: ThingMongoRepositoryFactory, inject: [MongoTokens.Connection] },
   // { provide: ThingTokens.Repository, useFactory: ThingPostgresRepositoryFactory, inject: [PostgresTokens.Database] },
   ```
9. **HTTP** — DTOs (class-validator) in `src/apps/app/dto/`, thin controller in `src/apps/app/controllers/`,
   `@Roles()`/`@Public()`. The controller dispatches integration events after a command that changed state.
   The entry module already has `providers: [AllExceptionsFilterProvider]`.
10. **Tests** — unit-test services with `InMemoryRepository` next to the code. Integration:
    `apps/<svc>/tests/app/<method>-<route>.spec.ts` starting with `import '../setup'`, using
    `setupFixture()` from `tests/app/fixture.ts` and data from `tests/helpers/generate-*.ts`; a
    `tests/app/postgres/*.spec.ts` twin with `describe.skip`.
11. **Docs** — `docs/api/<service>.md`, `.env.sample` for new config keys.

## Checks

- No Mongoose/Drizzle import outside `repositories/mongodb|postgresql/`.
- Every new query has a matching index (repository factory + migration).
- `pnpm typecheck && pnpm test` green; `pnpm nx build @exodus/<service>` still bundles.
