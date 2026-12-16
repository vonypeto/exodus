import { Module } from '@nestjs/common';
import { AuthGuardModule } from '@exodus/auth-guard';
import { ConfigModule } from '@exodus/config';
import { HealthController, RedisModule } from '@exodus/nestjs-infra';
import { AuthModule } from '../features/auth/auth.module';
import { TokenService } from '../features/token/token.service';
import { AuthPersistenceModules } from '../libs/persistence';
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

/** `--mode app`: HTTP API. */
@Module({
  imports: [
    ConfigModule.forRoot(),
    ...AuthPersistenceModules,
    RedisModule.forRoot(),
    AuthModule,
    LocalAuthGuardModule,
  ],
  controllers: [HealthController, AuthController, JwksController],
})
export class AppModule {}
