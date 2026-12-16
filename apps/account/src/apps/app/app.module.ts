import { Module } from '@nestjs/common';
import { AsyncEventDispatcherModule } from '@exodus/async-event-module';
import { AuthGuardModule } from '@exodus/auth-guard';
import { ConfigModule, ConfigService } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { ArqueModule } from '@exodus/nestjs-arque-module';
import {
  AllExceptionsFilterProvider,
  HealthController,
  arqueMongoOptions,
  // arquePostgresOptions,
  asyncEventDispatcherOptions,
} from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { AccountModule } from '../../features/account/account.module';
import { AccountConfigKeys, SERVICE_NAME } from '../../libs/config';
import { AccountController } from './controllers/account.controller';
import { AdminBootstrapService } from './admin-bootstrap.service';
import { DataloaderService } from './dataloader.service';

/** `--mode app`: HTTP API. Controllers dispatch async events for side effects after use cases. */
@Module({
  imports: [
    ConfigModule.forRoot(),
    // Read model: MongoDB active; PostgreSQL also needs the repository provider in account.module.ts.
    MongoDatabaseModule.forRoot({ uriConfigKey: AccountConfigKeys.MongoUri }),
    // PostgresDatabaseModule.forRoot({ uriConfigKey: AccountConfigKeys.PostgresUri }),
    // Event store (Arque).
    ArqueModule.forRootAsync({ useFactory: arqueMongoOptions, inject: [ConfigService] }),
    // ArqueModule.forRootAsync({ useFactory: arquePostgresOptions, inject: [ConfigService] }),
    AsyncEventDispatcherModule.forRootAsync({
      useFactory: (config: ConfigService) => asyncEventDispatcherOptions(config, SERVICE_NAME),
      inject: [ConfigService],
    }),
    AuthGuardModule.forRemoteJwks(),
    AccountModule,
  ],
  controllers: [HealthController, AccountController],
  providers: [AllExceptionsFilterProvider, DataloaderService, AdminBootstrapService],
})
export class AppModule {}
