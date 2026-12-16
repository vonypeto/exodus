import {
  Inject,
  Module,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Broker, Projection } from '@exodus/arque/core';
import type { ConfigAdapter, StoreAdapter, StreamAdapter } from '@exodus/arque/core';
import { ConfigModule, ConfigService } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { ArqueModule, Tokens as ArqueTokens } from '@exodus/nestjs-arque-module';
import { arqueMongoOptions /* , arquePostgresOptions */ } from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { AccountModule } from '../../features/account/account.module';
import { AccountTokens } from '../../features/account/libs/tokens';
import type { AccountRepository } from '../../features/account/repositories/account.repository';
import { AccountConfigKeys, SERVICE_NAME } from '../../libs/config';
import { MemberAccountCreatedEventHandler } from './handlers/member-account-created.handler';
import { MemberAccountProfileUpdatedEventHandler } from './handlers/member-account-profile-updated.handler';
import { MemberAccountStatusChangedEventHandler } from './handlers/member-account-status-changed.handler';
import type { AccountProjectionState } from './libs/types';

export const ACCOUNT_PROJECTION_ID = `${SERVICE_NAME}.projection.account`;

/** One handler per event, one file per handler (`handlers/<event>.handler.ts`). */
export const ACCOUNT_PROJECTION_HANDLERS = [
  MemberAccountCreatedEventHandler,
  MemberAccountProfileUpdatedEventHandler,
  MemberAccountStatusChangedEventHandler,
];

/**
 * `--mode projection -p account`: builds the account read model from events.
 * The broker routes events from the main stream to this projection's stream.
 */
@Module({
  imports: [
    ConfigModule.forRoot(),
    // Read model: MongoDB active; PostgreSQL also needs the repository provider in account.module.ts.
    MongoDatabaseModule.forRoot({ uriConfigKey: AccountConfigKeys.MongoUri }),
    // PostgresDatabaseModule.forRoot({ uriConfigKey: AccountConfigKeys.PostgresUri }),
    // Event store (Arque).
    ArqueModule.forRootAsync({ useFactory: arqueMongoOptions, inject: [ConfigService] }),
    // ArqueModule.forRootAsync({ useFactory: arquePostgresOptions, inject: [ConfigService] }),
    AccountModule,
  ],
})
export class AccountProjectionModule implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly broker: Broker;
  private readonly projection: Projection<AccountProjectionState>;

  constructor(
    @Inject(ArqueTokens.StoreAdapter) store: StoreAdapter,
    @Inject(ArqueTokens.StreamAdapter) stream: StreamAdapter,
    @Inject(ArqueTokens.ConfigAdapter) config: ConfigAdapter,
    @Inject(AccountTokens.Repository) accounts: AccountRepository
  ) {
    this.broker = new Broker(config, stream);
    this.projection = new Projection(
      store,
      stream,
      config,
      ACCOUNT_PROJECTION_HANDLERS as never,
      ACCOUNT_PROJECTION_ID,
      { accounts }
    );
  }

  async onApplicationBootstrap() {
    await this.broker.start();
    await this.projection.start();
  }

  async onApplicationShutdown() {
    await this.projection.stop();
    await this.broker.stop();
  }
}
