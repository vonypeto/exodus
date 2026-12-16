import { Injectable } from '@nestjs/common';
import { AsyncEventHandler } from '@exodus/async-event-module';
import { AuditAsyncEventType } from '@exodus/common';
import type { AuditLoggedAsyncEvent } from '@exodus/common';
import { ReportService } from '../../features/report/report.service';

const DEDUPLICATION_TTL_MS = 24 * 60 * 60 * 1000;

/** `--mode asyncevent` (topic `async-event-report`): stores the audit log. */
@Injectable()
export class AuditAsyncEventService {
  constructor(private readonly reports: ReportService) {}

  @AsyncEventHandler(AuditAsyncEventType.Logged, { deduplication: { ttl: DEDUPLICATION_TTL_MS } })
  async handleAuditLoggedAsyncEvent(event: AuditLoggedAsyncEvent) {
    await this.reports.recordAudit(event);
  }
}
