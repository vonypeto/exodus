import { Module } from '@nestjs/common';
import { AsyncEventModule } from '@exodus/async-event-module';
import { AsyncEventContexts } from '@exodus/common';
import { ConfigModule, ConfigService } from '@exodus/config';
import { asyncEventConsumerOptions } from '@exodus/nestjs-infra';
import { AccountCreatedHandler } from './account-created.handler';

/** `--mode async`: consumes `async-event-account`. */
@Module({
  imports: [
    ConfigModule.forRoot(),
    AsyncEventModule.forRootAsync({
      useFactory: (config: ConfigService) =>
        asyncEventConsumerOptions(config, AsyncEventContexts.Account),
      inject: [ConfigService],
    }),
  ],
  providers: [AccountCreatedHandler],
})
export class AsyncModule {}
