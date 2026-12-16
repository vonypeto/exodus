/**
 * PostgreSQL contract tests — skipped while MongoDB is the active database.
 *
 * To enable: uncomment the imports and fixture below, then change
 * `describe.skip` to `describe`. PGlite runs a real Postgres in-process,
 * so no Docker is needed. PGlite loads WebAssembly with a dynamic import,
 * so run with: `NODE_OPTIONS=--experimental-vm-modules pnpm test`
 * (or `pnpm test:postgres`).
 */
// import { PGlite } from '@electric-sql/pglite';
// import { drizzle } from 'drizzle-orm/pglite';
// import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
// import { DrizzleRepository } from './drizzle.repository';
import {
  ContractFixture,
  // ContractItem,
  describeRepositoryContract,
} from '@exodus/repository/testing';

// const contractItems = pgTable('contract_items', {
//   id: text('id').primaryKey(),
//   owner: text('owner').notNull(),
//   name: text('name').notNull().unique(),
//   score: integer('score').notNull(),
//   createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
//   archivedAt: timestamp('archived_at', { withTimezone: true }),
// });

async function setupPostgresFixture(): Promise<ContractFixture> {
  // const client = new PGlite();
  // await client.exec(`
  //   CREATE TABLE contract_items (
  //     id text COLLATE "C" PRIMARY KEY,
  //     owner text COLLATE "C" NOT NULL,
  //     name text NOT NULL UNIQUE,
  //     score integer NOT NULL,
  //     created_at timestamptz NOT NULL,
  //     archived_at timestamptz
  //   );
  // `);
  // const repository = new DrizzleRepository<ContractItem>({
  //   db: drizzle(client),
  //   table: contractItems,
  //   objectIdFields: ['owner'],
  // });
  // return {
  //   repository,
  //   reset: async () => {
  //     await client.exec('TRUNCATE contract_items');
  //   },
  //   teardown: () => client.close(),
  // };
  throw new Error('PostgreSQL fixture is commented out; see the header of this file');
}

describeRepositoryContract('PostgreSQL', setupPostgresFixture, describe.skip);
