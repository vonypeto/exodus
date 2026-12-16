import { Module } from '@nestjs/common';
import { MongoTokens } from '@exodus/mongodb-repository';
// import { PostgresTokens } from '@exodus/postgresql-repository';
import { ReportTokens } from './libs/tokens';
import { ReportService } from './report.service';
import { AccountSummaryMongoReaderFactory } from './repositories/mongodb/account-summary.mongodb.reader';
import { AuditMongoRepositoryFactory } from './repositories/mongodb/audit-entry.mongodb.repository';
import { ReportAccountMongoRepositoryFactory } from './repositories/mongodb/report-account.mongodb.repository';
// import { AccountSummaryPostgresReaderFactory } from './repositories/postgresql/account-summary.postgresql.reader';
// import { AuditPostgresRepositoryFactory } from './repositories/postgresql/audit-entry.postgresql.repository';
// import { ReportAccountPostgresRepositoryFactory } from './repositories/postgresql/report-account.postgresql.repository';

/**
 * Persistence: MongoDB is active; to use PostgreSQL swap the three providers below and the
 * database module in the entry modules (`src/apps/*`).
 */
@Module({
  providers: [
    // --- MongoDB (active) ---------------------------------------------------
    { provide: ReportTokens.AccountRepository, useFactory: ReportAccountMongoRepositoryFactory, inject: [MongoTokens.Connection] },
    { provide: ReportTokens.AuditRepository, useFactory: AuditMongoRepositoryFactory, inject: [MongoTokens.Connection] },
    { provide: ReportTokens.SummaryReader, useFactory: AccountSummaryMongoReaderFactory, inject: [MongoTokens.Connection] },
    // --- PostgreSQL ---------------------------------------------------------
    // { provide: ReportTokens.AccountRepository, useFactory: ReportAccountPostgresRepositoryFactory, inject: [PostgresTokens.Database] },
    // { provide: ReportTokens.AuditRepository, useFactory: AuditPostgresRepositoryFactory, inject: [PostgresTokens.Database] },
    // { provide: ReportTokens.SummaryReader, useFactory: AccountSummaryPostgresReaderFactory, inject: [PostgresTokens.Database] },
    ReportService,
  ],
  exports: [ReportService],
})
export class ReportModule {}
