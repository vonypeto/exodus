import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { DrizzleRepository, PostgresDatabase } from '@exodus/postgresql-repository';
import { ReportAccount } from '../report-account.repository';
import type { ReportAccountRepository } from '../report-account.repository';

/** Keep in sync with `apps/migration/migrations/postgres/*-create-report-tables.ts`. */
export const reportAccountsTable = pgTable(
  'report_accounts',
  {
    id: text('id').primaryKey(),
    status: text('status').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('report_accounts_created_at_idx').on(table.createdAt), index('report_accounts_status_idx').on(table.status)]
);

export function ReportAccountPostgresRepositoryFactory(db: PostgresDatabase): ReportAccountRepository {
  return new DrizzleRepository<ReportAccount>({ db, table: reportAccountsTable });
}
