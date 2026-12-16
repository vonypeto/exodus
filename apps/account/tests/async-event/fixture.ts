import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Connection } from 'mongoose';
import { ConfigService } from '@exodus/config';
import { MongoTokens } from '@exodus/mongodb-repository';
import {
  ProviderMock,
  arqueMocks,
  asyncEventConsumerMocks,
  asyncEventDispatcherMocks,
  startMongoMemoryServer,
} from '@exodus/testing';
import { AccountAsyncEventModule } from '../../src/apps/async-event/async-event.module';
import { AccountConfigKeys } from '../../src/libs/config';

/**
 * Boots the real `AccountAsyncEventModule` (consumers, account services,
 * MongoDB read model and event store) on fresh databases. Kafka and Redis never
 * connect: specs call the consumer services directly with an event, as Kafka
 * would, and `dispatch` records the events the consumers publish.
 */
export async function setupFixture(opts?: { mocks?: ProviderMock[] }) {
  const mongo = await startMongoMemoryServer();
  const dispatcher = asyncEventDispatcherMocks();

  let builder = Test.createTestingModule({ imports: [AccountAsyncEventModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        data: {
          NODE_ENV: 'test',
          [AccountConfigKeys.MongoUri]: mongo.uri(),
          EVENT_STORE_MONGODB_URI: mongo.uri(),
          KAFKA_BROKERS: 'localhost:19092',
          REDIS_ENDPOINT: 'localhost:6399',
        },
      })
    );

  const mocks = [
    ...asyncEventConsumerMocks(),
    ...arqueMocks(),
    ...dispatcher.mocks,
    ...(opts?.mocks ?? []),
  ];
  for (const { type, value } of mocks) {
    builder = builder.overrideProvider(type).useValue(value);
  }

  const module: TestingModule = await builder.compile();
  const app = module.createNestApplication({ logger: process.env['TEST_LOGS'] ? undefined : false });
  await app.init();
  await module.get<Connection>(MongoTokens.Connection).syncIndexes();

  return {
    module,
    dispatch: dispatcher.dispatch,
    teardown: async () => {
      await app.close();
    },
  };
}
