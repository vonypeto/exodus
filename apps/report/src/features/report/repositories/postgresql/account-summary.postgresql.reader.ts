import { count, gte, sql } from 'drizzle-orm';
import type { PostgresDatabase } from '@exodus/postgresql-repository';
import type { AccountSummary, AccountSummaryReader } from '../account-summary.reader';
import { reportAccountsTable as accounts } from './report-account.postgresql.repository';

export function AccountSummaryPostgresReaderFactory(db: PostgresDatabase): AccountSummaryReader {
  return {
    async summary(since: Date): Promise<AccountSummary> {
      const day = sql<string>`to_char(${accounts.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
      const [statusRows, dayRows] = await Promise.all([
        db.select({ status: accounts.status, count: count() }).from(accounts).groupBy(accounts.status),
        db.select({ day, count: count() }).from(accounts).where(gte(accounts.createdAt, since)).groupBy(day).orderBy(day),
      ]);
      const byStatus = Object.fromEntries(statusRows.map((row) => [row.status, Number(row.count)]));
      return {
        total: Object.values(byStatus).reduce((sum, value) => sum + value, 0),
        byStatus,
        registrationsByDay: dayRows.map((row) => ({ day: row.day, count: Number(row.count) })),
      };
    },
  };
}
