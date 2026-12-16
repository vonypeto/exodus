---
name: nestjs-feature
description: Add a new feature module to an Exodus service using the repository pattern with separate, identical MongoDB and PostgreSQL implementations, Symbol tokens, one feature service (commands and reads), typed ids, domain errors, DTOs, a controller, DataLoader by-id reads and integration tests with a `setupFixture()` per entry app. Use when asked to add an entity, endpoint, CRUD resource or new feature folder to apps/account, apps/auth, apps/report or a new service.
---

# Add a feature (repository pattern, MongoDB active / PostgreSQL ready)

Work in `apps/<service>/src/features/<feature>/` (Opexa layout). Copy the shape of
`apps/account/src/features/account` (event-sourced) or `apps/auth/src/features/auth` (plain service over the
`credential`/`session` repositories):

```
features/<feature>/
  <feature>.service.ts                   commands and reads (lists use connection(), findByIds for DataLoader)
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
   Use `Date`/`ObjectId`, never strings for ids. Input types for the feature live here too. New ids:
   `ObjectId.generate(ObjectType.Thing)`, appending `Thing` to `packages/shared/src/libs/object-type.ts`.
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
   `this.things.connection(filter, { first, after })` for lists (never `skip` on large tables), and
   `findByIds(ids)` (one `id: { in }` query) for the DataLoader. Services never dispatch async events.
8. **Module** — Mongo provider active, Postgres provider commented right below:
   ```ts
   { provide: ThingTokens.Repository, useFactory: ThingMongoRepositoryFactory, inject: [MongoTokens.Connection] },
   // { provide: ThingTokens.Repository, useFactory: ThingPostgresRepositoryFactory, inject: [PostgresTokens.Database] },
   ```
9. **HTTP** — DTOs (class-validator) in `src/apps/app/dto/`, thin controller in `src/apps/app/controllers/`,
   `@Roles()`/`@Public()`. By-id reads go through a `Thing` loader added to `DataloaderService`
   (`src/apps/app/dataloader.service.ts`; loaders live on the request object). The controller dispatches
   async events for side effects after the command (targets named, failure logged); state other services
   need reaches them through projections (ADR 0009). Admin routes that change data also dispatch
   `AuditLogged` to `[AsyncEventContexts.Report]` (see `account.controller.ts`, ADR 0010). The entry module
   already has `providers: [AllExceptionsFilterProvider]`.
10. **Tests** — unit-test services with `InMemoryRepository` next to the code. Integration:
    `apps/<svc>/tests/app/<method>-<route>.spec.ts` starting with `import '../setup'`, using
    `setupFixture()` from `tests/app/fixture.ts` and `generate*` helpers from `tests/helpers/generate-*.ts`;
    a `tests/app/postgres/*.spec.ts` twin with `describe.skip`.
11. **Docs** — `docs/api/<service>.md`, `.env.sample` for new config keys. A backoffice page for it goes in
    `apps/web/src/routes/backoffice.<name>.tsx` behind a feature flag (`docs/guides/frontend.md`).

## Checks

- No Mongoose/Drizzle import outside `repositories/mongodb|postgresql/`.
- Every new query has a matching index (repository factory + migration).
- `pnpm typecheck` and `TEST_RETRIES=0 pnpm test` green; `pnpm nx build @exodus/<service>` still bundles;
  then the `validate-change` skill.

## Gotchas

From `docs/runbooks/troubleshooting.md`:

- Rollup `"X" is not exported by …`: an interface was imported without `import type` into a decorated
  constructor or method.
- Bundle starts but DI fails with `Object`: decorator metadata was not emitted; the build must use
  `tsconfig.base.json`, as `tools/rollup/service.config.mjs` does.
- Integration test gets `400 Bad Request` on a valid body: several Nest apps ran at once in one Jest worker.
  Keep `maxConcurrency: 1` and validate with `TEST_RETRIES=0`.
