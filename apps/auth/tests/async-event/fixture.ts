import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Connection } from 'mongoose';
import { ConfigService } from '@exodus/config';
import { MongoTokens } from '@exodus/mongodb-repository';
import {
  ProviderMock,
  asyncEventConsumerMocks,
  redisMocks,
  startMongoMemoryServer,
} from '@exodus/testing';
import { AuthAsyncEventModule } from '../../src/apps/async-event/async-event.module';
import { AuthTokens } from '../../src/features/auth/libs/tokens';
import { InMemoryLoginThrottler } from '../../src/features/login-throttle/login-throttler';
import { PasswordHasher } from '../../src/features/password/password-hasher';
import { AuthConfigKeys } from '../../src/libs/config';

const TEST_SCRYPT_PARAMS = { N: 2 ** 10, r: 8, p: 1 };

/**
 * Boots the real `AuthAsyncEventModule` (consumers, auth services, MongoDB
 * repositories) on a fresh database. Kafka and Redis never connect: specs call
 * the consumer services directly with an event, as Kafka would.
 */
export async function setupFixture(opts?: { mocks?: ProviderMock[] }) {
  const mongo = await startMongoMemoryServer();

  let builder = Test.createTestingModule({ imports: [AuthAsyncEventModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        data: {
          NODE_ENV: 'test',
          [AuthConfigKeys.MongoUri]: mongo.uri(),
          AUTH_JWT_ISSUER: 'exodus-auth',
          AUTH_JWT_AUDIENCE: 'exodus',
          ACCOUNT_SERVICE_URL: 'http://account.test',
          INTERNAL_API_KEY: 'test-internal-key',
          KAFKA_BROKERS: 'localhost:19092',
          REDIS_ENDPOINT: 'redis://localhost:6399',
          REDLOCK_REDIS_ENDPOINTS: 'redis://localhost:6399',
        },
      })
    )
    .overrideProvider(AuthTokens.LoginThrottler)
    .useValue(new InMemoryLoginThrottler({ maxAttempts: 5, windowSeconds: 60 }))
    .overrideProvider(AuthTokens.PasswordHasher)
    .useValue(new PasswordHasher(TEST_SCRYPT_PARAMS));

  for (const { type, value } of [...asyncEventConsumerMocks(), ...redisMocks(), ...(opts?.mocks ?? [])]) {
    builder = builder.overrideProvider(type).useValue(value);
  }

  const module: TestingModule = await builder.compile();
  const app = module.createNestApplication({ logger: process.env['TEST_LOGS'] ? undefined : false });
  await app.init();
  await module.get<Connection>(MongoTokens.Connection).syncIndexes();

  return {
    module,
    teardown: async () => {
      await app.close();
    },
  };
}
