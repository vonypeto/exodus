import { Module } from '@nestjs/common';
import { AsyncEventDispatcherModule } from '@exodus/async-event-module';
import { AuthGuardModule } from '@exodus/auth-guard';
import { ConfigModule, ConfigService } from '@exodus/config';
import { HealthController, asyncEventDispatcherOptions } from '@exodus/nestjs-infra';
import { AccountModule } from '../features/account/account.module';
import { AccountEventsPublisherModule } from '../features/account/account-events-publisher.module';
import { AccountPersistenceModules } from '../libs/persistence';
import { SERVICE_NAME } from '../libs/service';
import { AccountController } from './controllers/account.controller';
import { InternalAccountController } from './controllers/internal-account.controller';

/** `--mode app`: HTTP API. */
@Module({
  imports: [
    ConfigModule.forRoot(),
    ...AccountPersistenceModules,
    AsyncEventDispatcherModule.forRootAsync({
      useFactory: (config: ConfigService) => asyncEventDispatcherOptions(config, SERVICE_NAME),
      inject: [ConfigService],
    }),
    AuthGuardModule.forRemoteJwks(),
    AccountEventsPublisherModule,
    AccountModule,
  ],
  controllers: [HealthController, AccountController, InternalAccountController],
})
export class AppModule {}
