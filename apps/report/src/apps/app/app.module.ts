import { Module } from '@nestjs/common';
import { AuthGuardModule } from '@exodus/auth-guard';
import { ConfigModule } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { AllExceptionsFilterProvider, HealthController } from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { ReportModule } from '../../features/report/report.module';
import { ReportConfigKeys } from '../../libs/config';
import { ReportController } from './controllers/report.controller';

/** `--mode app`: HTTP API (admin reports). */
@Module({
  imports: [
    ConfigModule.forRoot(),
    MongoDatabaseModule.forRoot({ uriConfigKey: ReportConfigKeys.MongoUri }),
    // PostgresDatabaseModule.forRoot({ uriConfigKey: ReportConfigKeys.PostgresUri }),
    AuthGuardModule.forRemoteJwks(),
    ReportModule,
  ],
  controllers: [HealthController, ReportController],
  providers: [AllExceptionsFilterProvider],
})
export class AppModule {}
