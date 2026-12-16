import { INestApplication, ModuleMetadata } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@exodus/config';
import { HealthController, configureHttpApp } from '@exodus/nestjs-infra';
import { AuthController } from '../src/app/controllers/auth.controller';
import { JwksController } from '../src/app/controllers/jwks.controller';
import { LocalAuthGuardModule } from '../src/app/app.module';
import { AccountClient, CreateAccountRequest } from '../src/features/account-client/account-client';
import { AuthModule } from '../src/features/auth/auth.module';
import { AuthTokens } from '../src/features/auth/libs/tokens';
import { InMemoryLoginThrottler } from '../src/features/login-throttle/login-throttler';
import { PasswordHasher } from '../src/features/password/password-hasher';

/** Records calls instead of reaching a real account service. */
export class FakeAccountClient implements AccountClient {
  readonly created: CreateAccountRequest[] = [];
  async createMemberAccount(request: CreateAccountRequest) {
    this.created.push(request);
  }
}

export const TEST_CONFIG = {
  NODE_ENV: 'test',
  AUTH_JWT_ISSUER: 'exodus-auth',
  AUTH_JWT_AUDIENCE: 'exodus',
  ACCOUNT_SERVICE_URL: 'http://account.test',
  INTERNAL_API_KEY: 'test-internal-key',
};

/**
 * Boots the real auth HTTP stack (controllers, guards, pipes, filters, service,
 * repositories) on top of the given persistence modules. Only the external
 * account service and Redis throttling are replaced by in-memory fakes.
 */
export async function createAuthTestApp(options: {
  config: Record<string, string>;
  persistence: NonNullable<ModuleMetadata['imports']>;
  overrides?: Array<{ token: symbol; value: unknown }>;
}): Promise<{ app: INestApplication; accountClient: FakeAccountClient }> {
  const accountClient = new FakeAccountClient();

  let builder = Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ data: { ...TEST_CONFIG, ...options.config } }),
      ...options.persistence,
      AuthModule,
      LocalAuthGuardModule,
    ],
    controllers: [HealthController, AuthController, JwksController],
  })
    .overrideProvider(AuthTokens.AccountClient)
    .useValue(accountClient)
    .overrideProvider(AuthTokens.LoginThrottler)
    .useValue(new InMemoryLoginThrottler({ maxAttempts: 3, windowSeconds: 60 }))
    .overrideProvider(AuthTokens.PasswordHasher)
    .useValue(new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 }));

  for (const { token, value } of options.overrides ?? []) {
    builder = builder.overrideProvider(token).useValue(value);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureHttpApp(app);
  await app.init();
  return { app, accountClient };
}
