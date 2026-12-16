import { Connection } from 'mongoose';
import { DEFAULT_MONGO_QUERY_TIMEOUT_MS } from '@exodus/mongodb-repository';
import type { AccountSummary, AccountSummaryReader } from '../account-summary.reader';
import { REPORT_ACCOUNTS_COLLECTION } from './report-account.mongodb.repository';

type FacetResult = {
  byStatus: { _id: string; count: number }[];
  byDay: { _id: string; count: number }[];
};

export function AccountSummaryMongoReaderFactory(connection: Connection): AccountSummaryReader {
  return {
    async summary(since: Date): Promise<AccountSummary> {
      const [result] = await connection
        .collection(REPORT_ACCOUNTS_COLLECTION)
        .aggregate<FacetResult>([
          {
            $facet: {
              byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
              byDay: [
                { $match: { createdAt: { $gte: since } } },
                { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
                { $sort: { _id: 1 } },
              ],
            },
          },
        ], { maxTimeMS: DEFAULT_MONGO_QUERY_TIMEOUT_MS })
        .toArray();
      const byStatus = Object.fromEntries((result?.byStatus ?? []).map(({ _id, count }) => [_id, count]));
      return {
        total: Object.values(byStatus).reduce((sum, count) => sum + count, 0),
        byStatus,
        registrationsByDay: (result?.byDay ?? []).map(({ _id, count }) => ({ day: _id, count })),
      };
    },
  };
}
