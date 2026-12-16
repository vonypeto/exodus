import {
  Inject,
  Module,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Broker, Projection } from '@exodus/arque/core';
import type { ConfigAdapter, StoreAdapter, StreamAdapter } from '@exodus/arque/core';
import { ConfigModule } from '@exodus/config';
import { Tokens as ArqueTokens } from '@exodus/nestjs-arque-module';
import { AccountModule } from '../../features/account/account.module';
import { AccountTokens } from '../../features/account/libs/tokens';
import type { AccountRepository } from '../../features/account/repositories/account.repository';
import { AccountPersistenceModules } from '../../libs/persistence';
import { SERVICE_NAME } from '../../libs/service';
import {
  AccountProjectionState,
  accountProjectionHandlers,
} from './account-projection.handlers';

export const ACCOUNT_PROJECTION_ID = `${SERVICE_NAME}.projection.account`;

/**
 * `--mode projection -p account`: builds the account read model from events.
 * The broker routes events from the main stream to this projection's stream.
 */
@Module({
  imports: [ConfigModule.forRoot(), ...AccountPersistenceModules, AccountModule],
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
      accountProjectionHandlers as never,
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
