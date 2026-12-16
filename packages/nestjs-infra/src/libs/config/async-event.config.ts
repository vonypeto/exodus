import { Logger } from '@nestjs/common';
import type {
  AsyncEventDispatcherModuleOptions,
  AsyncEventModuleOptions,
} from '@exodus/async-event-module';
import { ConfigService } from '@exodus/config';
import { kafkaBrokers, kafkaSecurity } from './kafka.config';
import { RedisConfigKeys } from './redis.config';

const DEFAULT_REDIS_PORT = 6379;
const DEFAULT_CONSUMER_CONCURRENCY = 5;

/**
 * Parses `REDIS_ENDPOINT` ("host:port", "redis://host:port", or "rediss://host:port"
 * for TLS, e.g. ElastiCache with in-transit encryption). Credentials come from
 * `REDIS_USERNAME` / `REDIS_PASSWORD` (unset = no AUTH).
 */
export function redisHostPort(config: ConfigService): {
  host: string;
  port: number;
  tls?: boolean;
  username?: string;
  password?: string;
} {
  // Required, as in `RedisModule`: a silent localhost fallback hides a missing setting in a deployment.
  const endpoint = config.getString(RedisConfigKeys.Endpoint) as string;
  const url = new URL(endpoint.includes('://') ? endpoint : `redis://${endpoint}`);
  return {
    host: url.hostname,
    port: Number(url.port || DEFAULT_REDIS_PORT),
    tls: url.protocol === 'rediss:' || undefined,
    username: config.getString(RedisConfigKeys.Username, { optional: true }),
    password: config.getString(RedisConfigKeys.Password, { optional: true }),
  };
}

/** Producer side: publish async events (Redis enables delayed events). */
export function asyncEventDispatcherOptions(
  config: ConfigService,
  serviceName: string
): AsyncEventDispatcherModuleOptions {
  return {
    id: serviceName,
    kafka: { brokers: kafkaBrokers(config), ...kafkaSecurity(config) },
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
    kafka: { brokers: kafkaBrokers(config), ...kafkaSecurity(config) },
    redis: redisHostPort(config),
    concurrency:
      config.getPositiveInteger('ASYNC_EVENT_CONCURRENCY', { optional: true }) ??
      DEFAULT_CONSUMER_CONCURRENCY,
    logger: new Logger(`${context}:async-event-consumer`),
  };
}
