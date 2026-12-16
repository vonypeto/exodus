import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Connection } from 'mongoose';
import supertest from 'supertest';
import { ConfigService } from '@exodus/config';
import { MongoTokens } from '@exodus/mongodb-repository';
import { configureHttpApp } from '@exodus/nestjs-infra';
import {
  ProviderMock,
  TEST_JWT_AUDIENCE,
  TEST_JWT_ISSUER,
  arqueMocks,
  asyncEventDispatcherMocks,
  createTestAccessTokens,
  startMongoMemoryServer,
} from '@exodus/testing';
import { PasswordHasher } from '@exodus/password-hasher';
import { AppModule } from '../../src/apps/app/app.module';
import { AccountTokens } from '../../src/features/account/libs/tokens';
import { AccountConfigKeys } from '../../src/libs/config';

/**
 * Boots the real account `AppModule` (controllers, guards, global filter,
 * command and query services, MongoDB read model and event store) on fresh
 * databases. Kafka and Redis never connect; `dispatch` records async events and
 * `signAccessToken` issues tokens the guard accepts.
 */
export async function setupFixture(opts?: { mocks?: ProviderMock[] }) {
  const mongo = await startMongoMemoryServer();
  const accessTokens = await createTestAccessTokens();
  const dispatcher = asyncEventDispatcherMocks();

  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        data: {
          NODE_ENV: 'test',
          [AccountConfigKeys.MongoUri]: mongo.uri(),
          EVENT_STORE_MONGODB_URI: mongo.uri(),
          KAFKA_BROKERS: 'localhost:19092',
          REDIS_ENDPOINT: 'localhost:6399',
          AUTH_JWKS_URL: 'http://auth.test/.well-known/jwks.json',
          AUTH_JWT_ISSUER: TEST_JWT_ISSUER,
          AUTH_JWT_AUDIENCE: TEST_JWT_AUDIENCE,
        },
      })
    );

  const mocks = [
    ...arqueMocks(),
    ...dispatcher.mocks,
    accessTokens.mock,
    { type: AccountTokens.PasswordHasher, value: new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 }) },
    ...(opts?.mocks ?? []),
  ];
  for (const { type, value } of mocks) {
    builder = builder.overrideProvider(type).useValue(value);
  }

  const module: TestingModule = await builder.compile();
  // `TEST_LOGS=1 pnpm test …` shows the application logs (e.g. the cause of a 500).
  const app = module.createNestApplication({ logger: process.env['TEST_LOGS'] ? undefined : false });
  configureHttpApp(app);
  await app.init();
  await module.get<Connection>(MongoTokens.Connection).syncIndexes();

  return {
    module,
    request: supertest(app.getHttpServer()),
    dispatch: dispatcher.dispatch,
    signAccessToken: accessTokens.sign,
    teardown: async () => {
      await app.close();
    },
  };
}

export type Fixture = Awaited<ReturnType<typeof setupFixture>>;
