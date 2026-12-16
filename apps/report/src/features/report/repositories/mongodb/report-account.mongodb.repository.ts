import { Connection } from 'mongoose';
import { MongooseRepository } from '@exodus/mongodb-repository';
import { AccountStatus } from '@exodus/common';
import { ReportAccount } from '../report-account.repository';
import type { ReportAccountRepository } from '../report-account.repository';

export const REPORT_ACCOUNTS_COLLECTION = 'report_accounts';

/** Indexes mirror `apps/migration/migrations/mongo/*-create-report-indexes.ts`. */
export function ReportAccountMongoRepositoryFactory(connection: Connection): ReportAccountRepository {
  return new MongooseRepository<ReportAccount>({
    connection,
    name: 'ReportAccount',
    collection: REPORT_ACCOUNTS_COLLECTION,
    fields: {
      status: { type: String, enum: Object.values(AccountStatus), required: true },
      createdAt: { type: Date, required: true },
      updatedAt: { type: Date, required: true },
    },
    indexes: [[{ status: 1 }], [{ createdAt: 1 }]],
  });
}
