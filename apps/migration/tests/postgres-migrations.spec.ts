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
// import { CredentialStatus } from '../../auth/src/features/credential/repositories/credential.repository';
// import * as authTables from '../migrations/postgres/1797388800-create-auth-tables';
// import * as accountsTable from '../migrations/postgres/1797388860-create-accounts-table';
// import * as byteOrderTextColumns from '../migrations/postgres/1797388920-byte-order-text-columns';
// import * as reservationsTable from '../migrations/postgres/1797406178-create-reservations-table';
// import { DuplicateKeyError } from '@exodus/repository';
// import { ReservationPostgresRepositoryFactory } from '../../account/src/features/reservation/repositories/postgresql/reservation.postgresql.repository';

describe.skip('PostgreSQL migrations', () => {
  test('apply idempotently, use byte-order text columns and match the Drizzle schema', async () => {
    // const client = new PGlite();
    // const context = {
    //   postgres: async () => ({ query: (sql: string) => client.exec(sql) }),
    //   log: () => undefined,
    // } as never;
    // await authTables.up(context);
    // await accountsTable.up(context);
    // await byteOrderTextColumns.up(context);
    // await reservationsTable.up(context);
    // await authTables.up(context); // second run must be a no-op
    //
    // const collations = await client.query<{ column_name: string; collation_name: string }>(
    //   `SELECT column_name, collation_name FROM information_schema.columns
    //    WHERE table_name IN ('accounts', 'credentials', 'sessions') AND data_type = 'text'`
    // );
    // expect(collations.rows.length).toBeGreaterThan(0);
    // expect(collations.rows.filter((row) => row.collation_name !== 'C')).toEqual([]);
    // const index = await client.query(`SELECT 1 FROM pg_indexes WHERE indexname = 'accounts_status_id_idx'`);
    // expect(index.rows).toHaveLength(1);
    //
    // const credentials = CredentialPostgresRepositoryFactory(drizzle(client));
    // const now = new Date();
    // await credentials.create({
    //   id: ObjectId.generate(), email: 'ada@example.com', username: 'ada', passwordHash: 'x',
    //   status: CredentialStatus.ACTIVE, roles: [AccountRole.Member], createdAt: now, updatedAt: now,
    // });
    // expect(await credentials.count()).toBe(1);
    //
    // const reservations = ReservationPostgresRepositoryFactory(drizzle(client));
    // const account = ObjectId.generate();
    // await reservations.createMany([{ id: ObjectId.generate(), key: 'email:ada@example.com', account, createdAt: now }]);
    // await expect(
    //   reservations.createMany([{ id: ObjectId.generate(), key: 'email:ada@example.com', account, createdAt: now }])
    // ).rejects.toBeInstanceOf(DuplicateKeyError);
    // expect((await reservations.findOne({ key: 'email:ada@example.com' }))?.account.equals(account)).toBe(true);
    // await reservationsTable.down(context);
    //
    // await byteOrderTextColumns.down(context);
    // const reverted = await client.query<{ collation_name: string | null }>(
    //   `SELECT collation_name FROM information_schema.columns WHERE table_name = 'accounts' AND column_name = 'email'`
    // );
    // expect(reverted.rows[0]?.collation_name).not.toBe('C');
    // const oldIndex = await client.query(`SELECT 1 FROM pg_indexes WHERE indexname = 'accounts_status_created_at_idx'`);
    // expect(oldIndex.rows).toHaveLength(1);
    // await accountsTable.down(context);
    // await authTables.down(context);
    // await client.close();
  });
});
