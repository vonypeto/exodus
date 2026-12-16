---
name: nestjs-feature
description: Add a new feature module to an Exodus service using the repository pattern with separate, identical MongoDB and PostgreSQL implementations, Symbol tokens, a use-case service, DTOs, a controller, an exception filter and tests. Use when asked to add an entity, endpoint, CRUD resource or new feature folder to apps/account, apps/auth or a new service.
---

# Add a feature (repository pattern, MongoDB active / PostgreSQL ready)

Work in `apps/<service>/src/features/<feature>/`. Copy the shape of `apps/auth/src/features/credential`:

```
features/<feature>/
  <feature>.types.ts                     entity type
  <feature>.service.ts                   use cases
  <feature>.module.ts                    wiring (Mongo active, Postgres commented)
  libs/tokens.ts, libs/errors.ts
  repositories/
    <feature>.repository.ts              interface only: Repository<Thing>
    mongodb/<feature>.mongodb.repository.ts
    postgresql/<feature>.postgresql.repository.ts
```

## Steps

1. **Types** — `export type Thing = Entity & { ... }` (`Entity` = `{ id: ObjectId }` from `@exodus/repository`);
   use `Date`/`ObjectId`, never strings for ids.
2. **Contract** — `repositories/<feature>.repository.ts`: `export type ThingRepository = Repository<Thing>;`
3. **MongoDB** — `repositories/mongodb/<feature>.mongodb.repository.ts`:
   ```ts
   import { MongooseRepository } from '@exodus/mongodb-repository';
   export function ThingMongoRepositoryFactory(connection: Connection): ThingRepository {
     return new MongooseRepository<Thing>({ connection, name: 'Thing', collection: 'things',
       objectIdFields: ['owner'], fields: { ... }, indexes: [[{ owner: 1 }]] });
   }
   ```
4. **PostgreSQL** — `repositories/postgresql/<feature>.postgresql.repository.ts`: Drizzle `pgTable` whose TS
   keys equal the entity fields (snake_case column names, `text` ids), then
   `new DrizzleRepository<Thing>({ db, table, objectIdFields: ['owner'] })` from `@exodus/postgresql-repository`.
5. **Migrations** — use the `database-migration` skill for both `mongo/` (indexes) and `postgres/` (table).
6. **Tokens** — `libs/tokens.ts`: `export const ThingTokens = { Repository: Symbol('ThingRepository') }`.
7. **Service** — `@Inject(ThingTokens.Repository) private readonly things: ThingRepository` with
   `import type { ThingRepository }`. Throw domain errors from `libs/errors.ts`, never `HttpException`.
8. **Module** — Mongo provider active, Postgres provider commented right below:
   ```ts
   { provide: ThingTokens.Repository, useFactory: ThingMongoRepositoryFactory, inject: [getConnectionToken()] },
   // { provide: ThingTokens.Repository, useFactory: ThingPostgresRepositoryFactory, inject: [PostgresTokens.Database] },
   ```
9. **HTTP** — DTOs (class-validator) in `app/dto/`, thin controller in `app/controllers/`, `@Roles()`/`@Public()`,
   and an exception filter mapping domain errors → status codes.
10. **Tests** — unit test the service with `InMemoryRepository`; HTTP integration with `mongodb-memory-server`
    + supertest (see `apps/auth/test/`); a skipped PostgreSQL twin with the PGlite fixture commented out.
11. **Docs** — `docs/api/<service>.md`, `.env.sample` for new config.

## Checks

- No Mongoose/Drizzle import outside `repositories/mongodb|postgresql/`.
- `pnpm typecheck && pnpm test` green; `pnpm nx build @exodus/<service>` still bundles.
