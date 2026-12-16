import { Module } from '@nestjs/common';
import { AsyncEventDispatcherModule, AsyncEventModule } from '@exodus/async-event-module';
import { AsyncEventContexts } from '@exodus/common';
import { ConfigModule, ConfigService } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { ArqueModule } from '@exodus/nestjs-arque-module';
import {
  arqueMongoOptions,
  // arquePostgresOptions,
  asyncEventConsumerOptions,
  asyncEventDispatcherOptions,
} from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { AccountModule } from '../../features/account/account.module';
import { AccountConfigKeys, SERVICE_NAME } from '../../libs/config';
import { AccountAsyncEventService } from './account-async-event.service';

/** `--mode asyncevent`: consumes `async-event-account` (MemberRegistered, AccountCreated). */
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
    AsyncEventModule.forRootAsync({
      useFactory: (config: ConfigService) =>
        asyncEventConsumerOptions(config, AsyncEventContexts.Account),
      inject: [ConfigService],
    }),
    AccountModule,
  ],
  providers: [AccountAsyncEventService],
})
export class AccountAsyncEventModule {}
