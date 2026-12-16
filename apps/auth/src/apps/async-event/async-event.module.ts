import { Module } from '@nestjs/common';
import { AsyncEventModule } from '@exodus/async-event-module';
import { AsyncEventContexts } from '@exodus/common';
import { ConfigModule, ConfigService } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { RedisModule, asyncEventConsumerOptions } from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { AuthModule } from '../../features/auth/auth.module';
import { AuthConfigKeys } from '../../libs/config';
import { AccountAsyncEventService } from './account-async-event.service';

/** `--mode asyncevent`: consumes `async-event-auth` (account lifecycle events). */
@Module({
  imports: [
    ConfigModule.forRoot(),
    // MongoDB active; PostgreSQL also needs the repository providers in auth.module.ts.
    MongoDatabaseModule.forRoot({ uriConfigKey: AuthConfigKeys.MongoUri }),
    // PostgresDatabaseModule.forRoot({ uriConfigKey: AuthConfigKeys.PostgresUri }),
    RedisModule.forRoot(),
    AuthModule,
    AsyncEventModule.forRootAsync({
      useFactory: (config: ConfigService) =>
        asyncEventConsumerOptions(config, AsyncEventContexts.Auth),
      inject: [ConfigService],
    }),
  ],
  providers: [AccountAsyncEventService],
})
export class AuthAsyncEventModule {}
