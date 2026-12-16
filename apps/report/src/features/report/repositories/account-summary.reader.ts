import { AccountStatus } from '@exodus/common';

export type AccountSummary = {
  total: number;
  byStatus: Partial<Record<AccountStatus, number>>;
  /** Registrations per UTC day (YYYY-MM-DD), oldest first. */
  registrationsByDay: { day: string; count: number }[];
};

/**
 * Aggregations run in the database (one round trip), not in Node. Implementations:
 * - `mongodb/account-summary.mongodb.reader.ts` (active): `$facet` + `$group`
 * - `postgresql/account-summary.postgresql.reader.ts`: `GROUP BY`
 */
export type AccountSummaryReader = { summary(since: Date): Promise<AccountSummary> };
