import { Module } from '@nestjs/common';
import { MongoTokens } from '@exodus/mongodb-repository';
import { Tokens as ArqueTokens } from '@exodus/nestjs-arque-module';
import { PasswordHasher } from '@exodus/password-hasher';
// import { PostgresTokens } from '@exodus/postgresql-repository';
import { AccountService } from './account.service';
import { AccountAggregateFactory } from './aggregates/account.aggregate';
import { AccountTokens } from './libs/tokens';
import { AccountMongoRepositoryFactory } from './repositories/mongodb/account.mongodb.repository';
import { ReservationMongoRepositoryFactory } from '../reservation/repositories/mongodb/reservation.mongodb.repository';
// import { AccountPostgresRepositoryFactory } from './repositories/postgresql/account.postgresql.repository';
// import { ReservationPostgresRepositoryFactory } from '../reservation/repositories/postgresql/reservation.postgresql.repository';

/**
 * Account feature: aggregate (write side) + read-model repository (query side).
 *
 * Persistence: MongoDB is active. To use PostgreSQL, swap the repository
 * provider below and the database modules in the entry modules
 * (`src/apps/app/app.module.ts`, `src/apps/account-projection/account-projection.module.ts`).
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
      inject: [MongoTokens.Connection],
    },
    {
      provide: AccountTokens.ReservationRepository,
      useFactory: ReservationMongoRepositoryFactory,
      inject: [MongoTokens.Connection],
    },
    // --- PostgreSQL ---------------------------------------------------------
    // {
    //   provide: AccountTokens.Repository,
    //   useFactory: AccountPostgresRepositoryFactory,
    //   inject: [PostgresTokens.Database],
    // },
    // {
    //   provide: AccountTokens.ReservationRepository,
    //   useFactory: ReservationPostgresRepositoryFactory,
    //   inject: [PostgresTokens.Database],
    // },
    { provide: AccountTokens.PasswordHasher, useFactory: () => new PasswordHasher() },
    AccountService,
  ],
  exports: [AccountService, AccountTokens.Repository],
})
export class AccountModule {}
