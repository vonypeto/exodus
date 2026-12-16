import { Inject, Injectable } from '@nestjs/common';
import { AccountStatus } from '@exodus/common';
import type { AuditLoggedAsyncEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { DuplicateKeyError } from '@exodus/repository';
import type { Connection } from '@exodus/repository';
import { ReportTokens } from './libs/tokens';
import type { AccountSummary, AccountSummaryReader } from './repositories/account-summary.reader';
import type { AuditEntry, AuditRepository } from './repositories/audit-entry.repository';
import type { ReportAccountRepository } from './repositories/report-account.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ReportService {
  constructor(
    @Inject(ReportTokens.AccountRepository) private readonly accounts: ReportAccountRepository,
    @Inject(ReportTokens.AuditRepository) private readonly audit: AuditRepository,
    @Inject(ReportTokens.SummaryReader) private readonly summaries: AccountSummaryReader
  ) {}

  accountSummary(days: number): Promise<AccountSummary> {
    // `days` UTC calendar days including today.
    const since = new Date(Date.now() - (days - 1) * DAY_MS);
    since.setUTCHours(0, 0, 0, 0);
    return this.summaries.summary(since);
  }

  auditLog(input: { first?: number; after?: string }): Promise<Connection<AuditEntry>> {
    return this.audit.connection({}, { first: input.first, after: input.after, order: 'desc' });
  }

  /** Projection: a replayed event finds the row already there. */
  async recordAccount(id: ObjectId, at: Date): Promise<void> {
    await this.ignoreDuplicate(this.accounts.create({ id, status: AccountStatus.ACTIVE, createdAt: at, updatedAt: at }));
  }

  async recordStatus(id: ObjectId, status: AccountStatus, at: Date): Promise<void> {
    await this.accounts.updateById(id, { status, updatedAt: at });
  }

  /** Async event: idempotent on the event id (Kafka delivers at least once). */
  async recordAudit(event: AuditLoggedAsyncEvent): Promise<void> {
    const { actor, action, target, changes } = event.payload;
    await this.ignoreDuplicate(this.audit.create({ id: event.id, actor, action, target, changes, at: event.timestamp }));
  }

  private async ignoreDuplicate(write: Promise<unknown>) {
    try {
      await write;
    } catch (error) {
      if (!(error instanceof DuplicateKeyError)) throw error;
    }
  }
}
