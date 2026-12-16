import { Logger } from '@nestjs/common';
import type {
  AsyncEventDispatcherModuleOptions,
  AsyncEventModuleOptions,
} from '@exodus/async-event-module';
import { ConfigService } from '@exodus/config';
import { kafkaBrokers } from './kafka.config';

const DEFAULT_REDIS_PORT = 6379;
const DEFAULT_CONSUMER_CONCURRENCY = 5;

/** Parses `REDIS_ENDPOINT` ("host:port" or "redis://host:port") for BullMQ. */
export function redisHostPort(config: ConfigService): { host: string; port: number } {
  const endpoint = config.getString('REDIS_ENDPOINT', { optional: true }) ?? 'localhost:6380';
  const url = new URL(endpoint.includes('://') ? endpoint : `redis://${endpoint}`);
  return { host: url.hostname, port: Number(url.port || DEFAULT_REDIS_PORT) };
}

/** Producer side: publish async events (Redis enables delayed events). */
export function asyncEventDispatcherOptions(
  config: ConfigService,
  serviceName: string
): AsyncEventDispatcherModuleOptions {
  return {
    id: serviceName,
    kafka: { brokers: kafkaBrokers(config) },
    redis: redisHostPort(config),
    categories: [
      { name: 'HIGH', allocation: 3 },
      { name: 'LOW', allocation: 1 },
    ],
    logger: new Logger(`${serviceName}:async-event-dispatcher`),
  };
}

/** Consumer side: handle async events published to `async-event-<context>`. */
export function asyncEventConsumerOptions(
  config: ConfigService,
  context: string
): AsyncEventModuleOptions {
  return {
    context,
    kafka: { brokers: kafkaBrokers(config) },
    redis: redisHostPort(config),
    concurrency:
      config.getNumber('ASYNC_EVENT_CONCURRENCY', { optional: true }) ??
      DEFAULT_CONSUMER_CONCURRENCY,
    logger: new Logger(`${context}:async-event-consumer`),
  };
}
