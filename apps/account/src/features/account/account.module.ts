import { Module } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Tokens as ArqueTokens } from '@exodus/nestjs-arque-module';
// import { PostgresTokens } from '@exodus/postgresql-repository';
import { AccountService } from './account.service';
import { AccountAggregateFactory } from './aggregates/account.aggregate';
import { AccountTokens } from './libs/tokens';
import { AccountMongoRepositoryFactory } from './repositories/mongodb/account.mongodb.repository';
// import { AccountPostgresRepositoryFactory } from './repositories/postgresql/account.postgresql.repository';

/**
 * Account feature: aggregate + read-model repository + use cases.
 *
 * Persistence: MongoDB is active. To use PostgreSQL, swap the repository
 * provider below and the database module in `libs/persistence.ts`.
 */
@Module({
  providers: [
    {
      provide: AccountTokens.Aggregate,
      useFactory: AccountAggregateFactory,
      inject: [ArqueTokens.StoreAdapter, ArqueTokens.StreamAdapter],
    },
    // --- MongoDB (active) ---------------------------------------------------
    {
      provide: AccountTokens.Repository,
      useFactory: AccountMongoRepositoryFactory,
      inject: [getConnectionToken()],
    },
    // --- PostgreSQL ---------------------------------------------------------
    // {
    //   provide: AccountTokens.Repository,
    //   useFactory: AccountPostgresRepositoryFactory,
    //   inject: [PostgresTokens.Database],
    // },
    AccountService,
  ],
  exports: [AccountService, AccountTokens.Repository],
})
export class AccountModule {}
