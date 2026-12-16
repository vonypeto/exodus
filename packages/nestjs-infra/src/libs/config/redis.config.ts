import Redis from 'ioredis';
import type { Settings as RedlockSettings } from '@sesamecare-oss/redlock';
import { ConfigService } from '@exodus/config';

export const RedisConfigKeys = {
  Endpoint: 'REDIS_ENDPOINT',
  RedlockEndpoints: 'REDLOCK_REDIS_ENDPOINTS',
  Username: 'REDIS_USERNAME',
  Password: 'REDIS_PASSWORD',
} as const;

const MAX_RETRIES_PER_REQUEST = 3;

/** Redlock tuning shared by every service. */
export const REDLOCK_SETTINGS: Partial<RedlockSettings> = {
  automaticExtensionThreshold: 250,
  retryCount: 10,
  driftFactor: 0.01,
  retryDelay: 200,
  retryJitter: 200,
};

/** Opens a Redis client for `endpoint` (`rediss://…` = TLS) with the shared credentials. */
export function connectRedis(endpoint: string, config: ConfigService): Redis {
  return new Redis(endpoint, {
    username: config.getString(RedisConfigKeys.Username, { optional: true }),
    password: config.getString(RedisConfigKeys.Password, { optional: true }),
    enableReadyCheck: true,
    lazyConnect: false,
    maxRetriesPerRequest: MAX_RETRIES_PER_REQUEST,
  });
}

/** One client per `REDLOCK_REDIS_ENDPOINTS` entry (comma separated). */
export function redlockClients(config: ConfigService): Redis[] {
  return (config.getString(RedisConfigKeys.RedlockEndpoints) as string)
    .split(',')
    .map((endpoint) => connectRedis(endpoint.trim(), config));
}
