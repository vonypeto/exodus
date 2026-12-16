import {
  Inject,
  Module,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Projection } from '@exodus/arque/core';
import type { ConfigAdapter, StoreAdapter, StreamAdapter } from '@exodus/arque/core';
import { ConfigModule, ConfigService } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { ArqueModule, Tokens as ArqueTokens } from '@exodus/nestjs-arque-module';
import { RedisModule, arqueMongoOptions /* , arquePostgresOptions */ } from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { AuthModule } from '../../features/auth/auth.module';
import { AuthService } from '../../features/auth/auth.service';
import { AuthConfigKeys, SERVICE_NAME } from '../../libs/config';
import { MemberAccountCreatedEventHandler } from './handlers/member-account-created.handler';
import { MemberAccountStatusChangedEventHandler } from './handlers/member-account-status-changed.handler';
import type { AccountProjectionState } from './libs/types';

export const ACCOUNT_PROJECTION_ID = `${SERVICE_NAME}.projection.account`;

export const ACCOUNT_PROJECTION_HANDLERS = [
  MemberAccountCreatedEventHandler,
  MemberAccountStatusChangedEventHandler,
];

/**
 * `--mode projection -p account`: builds sign-in credentials from the account
 * service's events. The account service's broker routes them to this stream.
 */
@Module({
  imports: [
    ConfigModule.forRoot(),
    MongoDatabaseModule.forRoot({ uriConfigKey: AuthConfigKeys.MongoUri }),
    // PostgresDatabaseModule.forRoot({ uriConfigKey: AuthConfigKeys.PostgresUri }),
    ArqueModule.forRootAsync({ useFactory: arqueMongoOptions, inject: [ConfigService] }),
    // ArqueModule.forRootAsync({ useFactory: arquePostgresOptions, inject: [ConfigService] }),
    RedisModule.forRoot(),
    AuthModule,
  ],
})
export class AccountProjectionModule implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly projection: Projection<AccountProjectionState>;

  constructor(
    @Inject(ArqueTokens.StoreAdapter) store: StoreAdapter,
    @Inject(ArqueTokens.StreamAdapter) stream: StreamAdapter,
    @Inject(ArqueTokens.ConfigAdapter) config: ConfigAdapter,
    auth: AuthService
  ) {
    this.projection = new Projection(
      store,
      stream,
      config,
      ACCOUNT_PROJECTION_HANDLERS as never,
      ACCOUNT_PROJECTION_ID,
      { auth }
    );
  }

  async onApplicationBootstrap() {
    await this.projection.start();
  }

  async onApplicationShutdown() {
    await this.projection.stop();
  }
}
