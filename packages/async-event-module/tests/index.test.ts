/**
 * Infrastructure test: needs Kafka + Redis from `pnpm infra:up`.
 * Run with `RUN_INFRA_TESTS=1 pnpm test packages/async-event-module`.
 */
import { faker } from '@faker-js/faker';
import { Injectable, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DeferredPromise } from '@open-draft/deferred-promise';
import { Kafka, logLevel } from 'kafkajs';
import { ObjectId } from '@exodus/object-id';
import {
  AsyncEvent,
  AsyncEventDispatcherModule,
  AsyncEventHandler,
  AsyncEventModule,
} from '../src';
import { AsyncEventDispatcherService } from '../src/async-event-dispatcher.service';

const KAFKA_BROKERS = (process.env['KAFKA_BROKERS'] ?? 'localhost:9192').split(',');
const REDIS = { host: 'localhost', port: Number(process.env['REDIS_PORT'] ?? 6380) };
const describeWithInfra = process.env['RUN_INFRA_TESTS'] ? describe : describe.skip;
const TEST_TIMEOUT_MS = 30_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function setupFixture() {
  const context = faker.word.noun();

  const kafka = new Kafka({ brokers: KAFKA_BROKERS, logLevel: logLevel.ERROR });
  const admin = kafka.admin();
  await admin.createTopics({
    topics: [{ topic: `async-event-${context}`, numPartitions: 4 }],
  });
  await admin.disconnect();

  const event = {
    id: ObjectId.generate(),
    type: `${faker.word.adjective()}${faker.word.noun()}${faker.word.verb()}`,
    payload: { message: faker.lorem.sentence() },
    timestamp: new Date(),
  };

  const promise = new DeferredPromise<AsyncEvent>();

  @Injectable()
  class TestAsyncEventService {
    private readonly logger = new Logger(TestAsyncEventService.name);

    @AsyncEventHandler(event.type, { deduplication: { ttl: 120_000 } })
    async handleAsyncEvent(received: typeof event) {
      this.logger.log(`handled ${received.type}`);
      promise.resolve(received);
    }
  }

  const modules = await Promise.all([
    Test.createTestingModule({
      imports: [
        AsyncEventDispatcherModule.forRootAsync({
          useFactory: async () => ({
            id: faker.string.alphanumeric(12),
            redis: REDIS,
            kafka: { brokers: KAFKA_BROKERS, transactionTimeout: 15_000 },
            categories: [
              { name: 'HIGH', allocation: 3 },
              { name: 'LOW', allocation: 1 },
            ],
          }),
        }),
      ],
    }).compile(),
    Test.createTestingModule({
      imports: [
        AsyncEventModule.forRootAsync({
          useFactory: async () => ({
            kafka: { brokers: KAFKA_BROKERS },
            context,
            redis: REDIS,
          }),
        }),
      ],
      providers: [TestAsyncEventService],
    }).compile(),
  ]);

  await Promise.all(modules.map((module) => module.init()));

  return {
    context,
    event,
    promise,
    dispatcher: modules[0].get(AsyncEventDispatcherService),
    teardown: () => Promise.all(modules.map((module) => module.close())),
  };
}

describeWithInfra('AsyncEventModule (Kafka + Redis)', () => {
  test(
    'dispatch',
    async () => {
      const { context, event, promise, dispatcher, teardown } = await setupFixture();
      await dispatcher.dispatch(context, event, { category: 'LOW' });
      await expect(promise).resolves.toEqual(event);
      await teardown();
    },
    TEST_TIMEOUT_MS
  );

  test(
    'delayed dispatch',
    async () => {
      const { context, event, promise, dispatcher, teardown } = await setupFixture();
      await dispatcher.dispatch(context, event, { category: 'LOW', delay: 2_000 });
      await expect(promise).resolves.toEqual(event);
      await teardown();
    },
    TEST_TIMEOUT_MS
  );

  test(
    'deduplication',
    async () => {
      const { context, event, promise, dispatcher, teardown } = await setupFixture();
      await dispatcher.dispatch(context, event, { category: 'LOW' });
      await dispatcher.dispatch(context, event, { category: 'LOW' });
      await promise;
      await sleep(500);
      await teardown();
    },
    TEST_TIMEOUT_MS
  );
});
