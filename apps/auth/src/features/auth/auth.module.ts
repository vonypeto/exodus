import { Module } from '@nestjs/common';
import { ConfigService } from '@exodus/config';
import { MongoTokens } from '@exodus/mongodb-repository';
import { InfraTokens } from '@exodus/nestjs-infra';
// import { PostgresTokens } from '@exodus/postgresql-repository';
import { HttpAccountClient } from '../account-client/account-client';
import { CredentialMongoRepositoryFactory } from '../credential/repositories/mongodb/credential.mongodb.repository';
// import { CredentialPostgresRepositoryFactory } from '../credential/repositories/postgresql/credential.postgresql.repository';
import { RedisLoginThrottler } from '../login-throttle/login-throttler';
import { PasswordHasher } from '../password/password-hasher';
import { SessionMongoRepositoryFactory } from '../session/repositories/mongodb/session.mongodb.repository';
// import { SessionPostgresRepositoryFactory } from '../session/repositories/postgresql/session.postgresql.repository';
import { TokenService } from '../token/token.service';
import { AuthService } from './auth.service';
import { accountClientOptionsFromConfig, authSettingsFromConfig } from './libs/config';
import { AuthTokens } from './libs/tokens';

/**
 * Auth feature wiring. Persistence: MongoDB is active; to use PostgreSQL swap
 * the two repository providers below and the database module in the entry modules
 * (`src/apps/app/app.module.ts`, `src/apps/async-event/async-event.module.ts`).
 */
@Module({
  providers: [
    // --- MongoDB (active) ---------------------------------------------------
    {
      provide: AuthTokens.CredentialRepository,
      useFactory: CredentialMongoRepositoryFactory,
      inject: [MongoTokens.Connection],
    },
    {
      provide: AuthTokens.SessionRepository,
      useFactory: SessionMongoRepositoryFactory,
      inject: [MongoTokens.Connection],
    },
    // --- PostgreSQL ---------------------------------------------------------
    // {
    //   provide: AuthTokens.CredentialRepository,
    //   useFactory: CredentialPostgresRepositoryFactory,
    //   inject: [PostgresTokens.Database],
    // },
    // {
    //   provide: AuthTokens.SessionRepository,
    //   useFactory: SessionPostgresRepositoryFactory,
    //   inject: [PostgresTokens.Database],
    // },
    {
      provide: AuthTokens.AccountClient,
      useFactory: (config: ConfigService) =>
        new HttpAccountClient(accountClientOptionsFromConfig(config)),
      inject: [ConfigService],
    },
    {
      provide: AuthTokens.LoginThrottler,
      useFactory: (redis) => new RedisLoginThrottler(redis),
      inject: [InfraTokens.Redis],
    },
    { provide: AuthTokens.PasswordHasher, useFactory: () => new PasswordHasher() },
    {
      provide: AuthTokens.AuthSettings,
      useFactory: authSettingsFromConfig,
      inject: [ConfigService],
    },
    {
      provide: TokenService,
      useFactory: (config: ConfigService) => TokenService.fromConfig(config),
      inject: [ConfigService],
    },
    AuthService,
  ],
  exports: [AuthService, TokenService],
})
export class AuthModule {}
