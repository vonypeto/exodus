import { jest } from '@jest/globals';
import { AsyncEventDispatcherService, Tokens as AsyncEventTokens } from '@exodus/async-event-module';
import { InfraTokens } from '@exodus/nestjs-infra';
import { Tokens as ArqueTokens } from '@exodus/nestjs-arque-module';

/** A provider override, applied with `builder.overrideProvider(type).useValue(value)`. */
export type ProviderMock = { type: unknown; value: unknown };

const resolved = () => Promise.resolve();

/** Arque stream adapter that never reaches Kafka. */
export function streamAdapterMock() {
  return {
    init: jest.fn(resolved),
    close: jest.fn(resolved),
    sendEvents: jest.fn(resolved),
    subscribe: jest.fn(resolved),
  };
}

export function arqueMocks(): ProviderMock[] {
  return [{ type: ArqueTokens.StreamAdapter, value: streamAdapterMock() }];
}

/**
 * Producer side of async events: Kafka, BullMQ and Redis never connect, and
 * `dispatch` is a mock the spec can assert on.
 */
export function asyncEventDispatcherMocks() {
  const dispatch = jest.fn(resolved);
  const mocks: ProviderMock[] = [
    { type: AsyncEventTokens.Kafka, value: {} },
    { type: AsyncEventTokens.KafkaProducer, value: { connect: resolved, disconnect: resolved, send: resolved } },
    { type: AsyncEventTokens.BullMQQueue, value: { add: resolved, close: resolved } },
    { type: AsyncEventTokens.BullMQWorker, value: { close: resolved } },
    { type: AsyncEventTokens.Redis, value: { disconnect: resolved, quit: resolved } },
    { type: AsyncEventDispatcherService, value: { dispatch } },
  ];
  return { mocks, dispatch };
}

/** Consumer side of async events: the Kafka consumer subscribes and runs as a no-op. */
export function asyncEventConsumerMocks(): ProviderMock[] {
  return [
    { type: AsyncEventTokens.Kafka, value: {} },
    {
      type: AsyncEventTokens.KafkaConsumer,
      value: { connect: resolved, subscribe: resolved, run: resolved, disconnect: resolved },
    },
    { type: AsyncEventTokens.Redis, value: { disconnect: resolved, quit: resolved } },
  ];
}

/** `RedisModule` clients (data client + Redlock) that never connect. */
export function redisMocks(): ProviderMock[] {
  return [
    { type: InfraTokens.Redis, value: { quit: resolved, disconnect: resolved } },
    { type: InfraTokens.Redlock, value: { quit: resolved, using: jest.fn() } },
  ];
}
