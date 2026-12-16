import { joser } from '@exodus/joser';
import { ObjectId } from '@exodus/object-id';
import type { DiscoveryService } from '@nestjs/core';
import type { Cluster } from 'ioredis';
import type { Consumer, KafkaMessage, Producer } from 'kafkajs';
import { AsyncEventDispatcherService } from './async-event-dispatcher.service';
import { AsyncEventModule } from './async-event.module';
import { dispatch } from './dispatch';
import type { AsyncEventModuleOptions } from './libs/config';
import type { AsyncEvent } from './libs/types';

const DEDUPLICATION_TTL_MS = 60_000;
const noop = async () => undefined;

function generateEvent(): AsyncEvent {
  return { id: ObjectId.generate(), type: 'SomethingHappened', payload: { n: 1 }, timestamp: new Date() };
}

function toMessage(event: AsyncEvent): KafkaMessage {
  return {
    key: null,
    value: Buffer.from(JSON.stringify(joser.serialize(event)), 'utf8'),
    timestamp: Date.now().toString(),
    attributes: 0,
    offset: '0',
    headers: { id: event.id.buffer, type: Buffer.from(event.type, 'utf8') },
  };
}

/** Just enough of ioredis for `EXISTS` and `SET … PX`. */
function fakeRedis() {
  const keys = new Set<string>();
  return {
    keys,
    exists: async (key: string) => Number(keys.has(key)),
    set: async (key: string) => (keys.add(key), 'OK'),
  };
}

/** The consumer module with one handler registered, without Kafka. */
function setupConsumer(
  handler: (event: AsyncEvent) => Promise<void>,
  options: Partial<AsyncEventModuleOptions> = {}
) {
  const redis = fakeRedis();
  const handlers = new Map([
    ['SomethingHappened', { handler, opts: { deduplication: { ttl: DEDUPLICATION_TTL_MS } } }],
  ]);
  const consumerModule = new AsyncEventModule(
    {} as DiscoveryService,
    handlers,
    { context: 'test', kafka: { brokers: [] }, ...options } as unknown as AsyncEventModuleOptions,
    {} as Consumer,
    redis as unknown as Cluster
  );
  return { consumerModule, redis };
}

/** A logger whose calls can be inspected (Nest `Logger` shape). */
function fakeLogger() {
  return { error: jest.fn(), warn: jest.fn(), log: jest.fn(), verbose: jest.fn() };
}

const PERSONAL_EMAIL = 'ada@example.com';

function eventWithPersonalData(): AsyncEvent {
  return { ...generateEvent(), payload: { email: PERSONAL_EMAIL } };
}

describe('dispatch', () => {
  test('rejects when Kafka rejects, so the caller can compensate', async () => {
    const producer = { sendBatch: jest.fn().mockRejectedValue(new Error('broker down')) } as unknown as Producer;

    await expect(dispatch({ producer }, 'account', generateEvent())).rejects.toThrow('broker down');
  });

  test('publishes one message per context topic', async () => {
    const sendBatch = jest.fn().mockResolvedValue([]);

    await dispatch({ producer: { sendBatch } as unknown as Producer }, ['account', 'auth'], generateEvent());

    expect(sendBatch.mock.calls[0][0].topicMessages.map((m: { topic: string }) => m.topic)).toEqual([
      'async-event-account',
      'async-event-auth',
    ]);
  });
});

describe('AsyncEventModule.handleMessage (at-least-once)', () => {
  test('a failing handler rejects (no commit), is not marked handled, and the redelivery is handled', async () => {
    const handler = jest.fn().mockRejectedValueOnce(new Error('database blip')).mockResolvedValue(undefined);
    const { consumerModule, redis } = setupConsumer(handler);
    const message = toMessage(generateEvent());

    await expect(consumerModule.handleMessage(message, noop)).rejects.toThrow('database blip');
    expect(redis.keys.size).toBe(0);

    await consumerModule.handleMessage(message, noop);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  test.each(['test', 'development', 'production'])(
    'a delivered-twice event is handled once (NODE_ENV=%s)',
    async (nodeEnv) => {
      const previous = process.env['NODE_ENV'];
      process.env['NODE_ENV'] = nodeEnv;
      try {
        const handler = jest.fn().mockResolvedValue(undefined);
        const { consumerModule } = setupConsumer(handler);
        const message = toMessage(generateEvent());

        await consumerModule.handleMessage(message, noop);
        await consumerModule.handleMessage(message, noop);

        expect(handler).toHaveBeenCalledTimes(1);
      } finally {
        process.env['NODE_ENV'] = previous;
      }
    }
  );

  test('a malformed message is skipped instead of blocking the partition', async () => {
    const handler = jest.fn();
    const { consumerModule } = setupConsumer(handler);
    const message = { ...toMessage(generateEvent()), value: Buffer.from('not json') };

    await expect(consumerModule.handleMessage(message, noop)).resolves.toBeUndefined();
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('AsyncEventModule logging (no payloads: they can hold personal data)', () => {
  test('a malformed message logs its id and type, not its value', async () => {
    const { consumerModule } = setupConsumer(jest.fn());
    const logger = fakeLogger();
    Object.assign(consumerModule, { logger });
    const event = eventWithPersonalData();
    const message = { ...toMessage(event), value: Buffer.from(`not json ${PERSONAL_EMAIL}`) };

    await consumerModule.handleMessage(message, noop);

    expect(logger.error).toHaveBeenCalledWith(
      'failed to deserialize async event',
      expect.objectContaining({ id: event.id.toString(), type: event.type })
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(PERSONAL_EMAIL);
  });

  test.each(['onAsyncEventReceived', 'onAsyncEventProcessed'])(
    'a failing %s hook logs the event id and type only',
    async (hook) => {
      const logger = fakeLogger();
      const { consumerModule } = setupConsumer(jest.fn().mockResolvedValue(undefined), {
        logger: logger as never,
        [hook]: jest.fn().mockRejectedValue(new Error('hook failed')),
      });
      const event = eventWithPersonalData();

      await consumerModule.handleMessage(toMessage(event), noop);

      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining(hook),
        expect.objectContaining({ id: event.id.toString(), type: event.type })
      );
      expect(JSON.stringify(logger.error.mock.calls)).not.toContain(PERSONAL_EMAIL);
    }
  );

  test('a delayed dispatch without a queue logs the event id and type only', async () => {
    const logger = fakeLogger();
    const dispatcher = new AsyncEventDispatcherService(
      { id: 'test', kafka: { brokers: [] }, logger: logger as never },
      {} as Producer,
      undefined as never
    );
    const event = eventWithPersonalData();

    await dispatcher.dispatch('account', event, { delay: 1_000 });

    expect(logger.error).toHaveBeenCalledWith(
      'queue is not configured',
      expect.objectContaining({ id: event.id.toString(), type: event.type })
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(PERSONAL_EMAIL);
  });
});
