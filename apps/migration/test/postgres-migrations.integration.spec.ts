/**
 * PostgreSQL migrations — skipped while MongoDB is the active database.
 *
 * To enable: uncomment the imports and fixture, change `describe.skip` to
 * `describe`, and run with `NODE_OPTIONS=--experimental-vm-modules` (`pnpm test:postgres`).
 * It applies the real SQL migrations to PGlite (in-process Postgres) and checks
 * the Drizzle repositories can read and write the resulting tables.
 */
// import { PGlite } from '@electric-sql/pglite';
// import { drizzle } from 'drizzle-orm/pglite';
// import { ObjectId } from '@exodus/object-id';
// import { AccountRole } from '@exodus/common';
// import { CredentialPostgresRepositoryFactory } from '../../auth/src/features/credential/repositories/postgresql/credential.postgresql.repository';
// import { CredentialStatus } from '../../auth/src/features/credential/credential.types';
// import * as authTables from '../migrations/postgres/1797388800-create-auth-tables';
// import * as accountsTable from '../migrations/postgres/1797388860-create-accounts-table';

describe.skip('PostgreSQL migrations', () => {
  test('apply idempotently and match the Drizzle schema', async () => {
    // const client = new PGlite();
    // const context = {
    //   postgres: async () => ({ query: (sql: string) => client.exec(sql) }),
    //   log: () => undefined,
    // } as never;
    // await authTables.up(context);
    // await accountsTable.up(context);
    // await authTables.up(context); // second run must be a no-op
    //
    // const credentials = CredentialPostgresRepositoryFactory(drizzle(client));
    // const now = new Date();
    // await credentials.create({
    //   id: ObjectId.generate(), email: 'ada@example.com', username: 'ada', passwordHash: 'x',
    //   status: CredentialStatus.ACTIVE, roles: [AccountRole.Member], createdAt: now, updatedAt: now,
    // });
    // expect(await credentials.count()).toBe(1);
    //
    // await accountsTable.down(context);
    // await authTables.down(context);
    // await client.close();
  });
});
