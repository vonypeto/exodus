import { Module } from '@nestjs/common';
import { AuthGuardModule } from '@exodus/auth-guard';
import { ConfigModule } from '@exodus/config';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { AllExceptionsFilterProvider, HealthController, RedisModule } from '@exodus/nestjs-infra';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';
import { AuthModule } from '../../features/auth/auth.module';
import { TokenService } from '../../features/token/token.service';
import { AuthConfigKeys } from '../../libs/config';
import { AuthController } from './controllers/auth.controller';
import { JwksController } from './controllers/jwks.controller';

/** Verifies access tokens with the service's own key set (no HTTP call to itself). */
export const LocalAuthGuardModule = AuthGuardModule.forRootAsync({
  imports: [AuthModule],
  useFactory: (tokens: TokenService) => ({
    keys: tokens.localKeySet(),
    issuer: tokens.issuer,
    audience: tokens.audience,
  }),
  inject: [TokenService],
});

/** `--mode app`: HTTP API (sign-in, tokens, JWKS). */
@Module({
  imports: [
    ConfigModule.forRoot(),
    // MongoDB active; PostgreSQL also needs the repository providers in auth.module.ts.
    MongoDatabaseModule.forRoot({ uriConfigKey: AuthConfigKeys.MongoUri }),
    // PostgresDatabaseModule.forRoot({ uriConfigKey: AuthConfigKeys.PostgresUri }),
    RedisModule.forRoot(),
    AuthModule,
    LocalAuthGuardModule,
  ],
  controllers: [HealthController, AuthController, JwksController],
  providers: [AllExceptionsFilterProvider],
})
export class AppModule {}
