import { Module } from '@nestjs/common';
import { AsyncEventModule } from '@exodus/async-event-module';
import { AsyncEventContexts } from '@exodus/common';
import { ConfigModule, ConfigService } from '@exodus/config';
import { asyncEventConsumerOptions } from '@exodus/nestjs-infra';
import { AccountAsyncEventService } from './account-async-event.service';

/**
 * `--mode asyncevent`: consumes `async-event-account`. Import the feature modules
 * (and their databases) here when a handler needs them.
 */
@Module({
  imports: [
    ConfigModule.forRoot(),
    AsyncEventModule.forRootAsync({
      useFactory: (config: ConfigService) =>
        asyncEventConsumerOptions(config, AsyncEventContexts.Account),
      inject: [ConfigService],
    }),
  ],
  providers: [AccountAsyncEventService],
})
export class AccountAsyncEventModule {}
