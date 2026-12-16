import { Module } from '@nestjs/common';
import { AsyncEventModule } from '@exodus/async-event-module';
import { AsyncEventContexts } from '@exodus/common';
import { ConfigModule, ConfigService } from '@exodus/config';
import { RedisModule, asyncEventConsumerOptions } from '@exodus/nestjs-infra';
import { AuthModule } from '../features/auth/auth.module';
import { AuthPersistenceModules } from '../libs/persistence';
import { AccountStatusChangedHandler } from './account-status-changed.handler';

/** `--mode async`: consumes `async-event-auth` (account lifecycle events). */
@Module({
  imports: [
    ConfigModule.forRoot(),
    ...AuthPersistenceModules,
    RedisModule.forRoot(),
    AuthModule,
    AsyncEventModule.forRootAsync({
      useFactory: (config: ConfigService) =>
        asyncEventConsumerOptions(config, AsyncEventContexts.Auth),
      inject: [ConfigService],
    }),
  ],
  providers: [AccountStatusChangedHandler],
})
export class AsyncModule {}
