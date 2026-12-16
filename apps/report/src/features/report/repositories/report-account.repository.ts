import { Entity, Repository } from '@exodus/repository';
import { AccountStatus } from '@exodus/common';

/** The report's own copy of each account (projected from account events): only what reports need. */
export type ReportAccount = Entity & {
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Implementations:
 * - `mongodb/report-account.mongodb.repository.ts` (active)
 * - `postgresql/report-account.postgresql.repository.ts`
 */
export type ReportAccountRepository = Repository<ReportAccount>;
