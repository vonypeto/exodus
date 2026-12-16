import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { DrizzleRepository, PostgresDatabase } from '@exodus/postgresql-repository';
import { Account } from '../account.repository';
import type { AccountRepository } from '../account.repository';

/**
 * PostgreSQL schema for the account read model. Keep in sync with
 * `apps/migration/migrations/postgres/` (`create-accounts-table`, `byte-order-text-columns`):
 * the migrations own DDL details Drizzle cannot express, such as `COLLATE "C"`
 * on every text column.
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
  // Keyset pagination: equality field first, then the cursor field.
  (table) => [index('accounts_status_id_idx').on(table.status, table.id)]
);

/** PostgreSQL implementation (`inject: [PostgresTokens.Database]`). */
export function AccountPostgresRepositoryFactory(db: PostgresDatabase): AccountRepository {
  return new DrizzleRepository<Account>({ db, table: accountsTable });
}
