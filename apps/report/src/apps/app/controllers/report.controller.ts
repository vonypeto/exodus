import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '@exodus/auth-guard';
import { AccountRole } from '@exodus/common';
import type { Connection } from '@exodus/repository';
import { ReportService } from '../../../features/report/report.service';
import type { AccountSummary } from '../../../features/report/repositories/account-summary.reader';
import type { AuditEntry } from '../../../features/report/repositories/audit-entry.repository';
import { AuditQueryDto, SummaryQueryDto } from '../dto/report.dto';

/** Backoffice reports: admins only. */
@Controller('reports')
@Roles(AccountRole.Admin)
export class ReportController {
  constructor(private readonly reports: ReportService) {}

  /** `GET /reports/accounts/summary?days=30`: totals, by status, registrations per day. */
  @Get('accounts/summary')
  summary(@Query() query: SummaryQueryDto): Promise<AccountSummary> {
    return this.reports.accountSummary(query.days);
  }

  /** `GET /reports/audit?first=20&after=<cursor>` (newest first). */
  @Get('audit')
  audit(@Query() query: AuditQueryDto): Promise<Connection<AuditEntry>> {
    return this.reports.auditLog(query);
  }
}
