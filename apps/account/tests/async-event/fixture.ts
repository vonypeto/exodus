import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@exodus/config';
import { ProviderMock, asyncEventConsumerMocks } from '@exodus/testing';
import { AccountAsyncEventModule } from '../../src/apps/async-event/async-event.module';

/**
 * Boots the real `AccountAsyncEventModule`. Kafka and Redis never connect:
 * specs call the consumer services directly with an event, as Kafka would.
 */
export async function setupFixture(opts?: { mocks?: ProviderMock[] }) {
  let builder = Test.createTestingModule({ imports: [AccountAsyncEventModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        data: { NODE_ENV: 'test', KAFKA_BROKERS: 'localhost:19092', REDIS_ENDPOINT: 'localhost:6399' },
      })
    );

  for (const { type, value } of [...asyncEventConsumerMocks(), ...(opts?.mocks ?? [])]) {
    builder = builder.overrideProvider(type).useValue(value);
  }

  const module: TestingModule = await builder.compile();
  const app = module.createNestApplication({ logger: process.env['TEST_LOGS'] ? undefined : false });
  await app.init();

  return {
    module,
    teardown: async () => {
      await app.close();
    },
  };
}
