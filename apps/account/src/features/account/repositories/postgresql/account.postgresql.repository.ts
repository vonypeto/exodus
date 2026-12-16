import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { DrizzleRepository, PostgresDatabase } from '@exodus/postgresql-repository';
import { Account } from '../../account.types';
import type { AccountRepository } from '../account.repository';

/**
 * PostgreSQL schema for the account read model.
 * Keep in sync with `apps/migration/migrations/postgres/*-create-accounts-table.ts`.
 */
export const accountsTable = pgTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull().unique(),
    username: text('username').notNull().unique(),
    type: text('type').notNull(),
    roles: text('roles').array().notNull().default([]),
    status: text('status').notNull(),
    firstName: text('first_name'),
    lastName: text('last_name'),
    phoneNumber: text('phone_number'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('accounts_status_created_at_idx').on(table.status, table.createdAt)]
);

/** PostgreSQL implementation (`inject: [PostgresTokens.Database]`). */
export function AccountPostgresRepositoryFactory(db: PostgresDatabase): AccountRepository {
  return new DrizzleRepository<Account>({ db, table: accountsTable });
}
