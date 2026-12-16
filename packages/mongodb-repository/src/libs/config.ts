import type { MongooseModuleFactoryOptions } from '@nestjs/mongoose';
import { ConfigService } from '@exodus/config';

export type MongoDatabaseModuleOptions = {
  /** Config key holding the connection string, e.g. `AUTH_MONGODB_URI`. */
  uriConfigKey: string;
  /** Config key holding the pool size (default {@link DEFAULT_MONGODB_POOL_SIZE}). */
  poolSizeConfigKey?: string;
};

export const DEFAULT_MONGODB_POOL_SIZE = 10;
export const MONGODB_POOL_SIZE_CONFIG_KEY = 'MONGODB_POOL_SIZE';
const MIN_POOL_RATIO = 0.4;
const SOCKET_TIMEOUT_MS = 60_000;
const HEARTBEAT_FREQUENCY_MS = 2_000;
const SERVER_SELECTION_TIMEOUT_MS = 30_000;

/** Builds the shared Mongoose connection options for every service. */
export function mongooseOptions(
  config: ConfigService,
  options: MongoDatabaseModuleOptions
): MongooseModuleFactoryOptions {
  const poolSize =
    config.getPositiveInteger(options.poolSizeConfigKey ?? MONGODB_POOL_SIZE_CONFIG_KEY, {
      optional: true,
    }) ?? DEFAULT_MONGODB_POOL_SIZE;

  return {
    uri: config.getString(options.uriConfigKey),
    minPoolSize: Math.floor(poolSize * MIN_POOL_RATIO),
    maxPoolSize: poolSize,
    socketTimeoutMS: SOCKET_TIMEOUT_MS,
    heartbeatFrequencyMS: HEARTBEAT_FREQUENCY_MS,
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    // Production indexes are created by migrations, not at startup.
    autoIndex: config.getString('NODE_ENV', { optional: true }) !== 'production',
  };
}
