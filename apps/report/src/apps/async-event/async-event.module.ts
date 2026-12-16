import { Module } from '@nestjs/common';
import { AsyncEventModule } from '@exodus/async-event-module';
import { AsyncEventContexts } from '@exodus/common';
import { ConfigModule, ConfigService } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { asyncEventConsumerOptions } from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { ReportModule } from '../../features/report/report.module';
import { ReportConfigKeys } from '../../libs/config';
import { AuditAsyncEventService } from './audit-async-event.service';

@Module({
  imports: [
    ConfigModule.forRoot(),
    MongoDatabaseModule.forRoot({ uriConfigKey: ReportConfigKeys.MongoUri }),
    // PostgresDatabaseModule.forRoot({ uriConfigKey: ReportConfigKeys.PostgresUri }),
    AsyncEventModule.forRootAsync({
      useFactory: (config: ConfigService) => asyncEventConsumerOptions(config, AsyncEventContexts.Report),
      inject: [ConfigService],
    }),
    ReportModule,
  ],
  providers: [AuditAsyncEventService],
})
export class ReportAsyncEventModule {}
