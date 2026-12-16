import { DynamicModule } from '@nestjs/common';
import { MongooseModule, MongooseModuleFactoryOptions } from '@nestjs/mongoose';
import { ConfigService } from '@exodus/config';

export type MongoDatabaseModuleOptions = {
  /** Config key holding the connection string, e.g. `AUTH_MONGODB_URI`. */
  uriConfigKey: string;
  /** Config key holding the pool size (default 10). */
  poolSizeConfigKey?: string;
};

const DEFAULT_POOL_SIZE = 10;
const MIN_POOL_RATIO = 0.4;

/** Builds the shared Mongoose connection options for every service. */
export function mongooseOptions(
  config: ConfigService,
  options: MongoDatabaseModuleOptions
): MongooseModuleFactoryOptions {
  const poolSize =
    config.getNumber(options.poolSizeConfigKey ?? 'MONGODB_POOL_SIZE', {
      optional: true,
    }) ?? DEFAULT_POOL_SIZE;

  return {
    uri: config.getString(options.uriConfigKey),
    minPoolSize: Math.floor(poolSize * MIN_POOL_RATIO),
    maxPoolSize: poolSize,
    socketTimeoutMS: 60_000,
    heartbeatFrequencyMS: 2_000,
    serverSelectionTimeoutMS: 30_000,
    autoIndex: config.getString('NODE_ENV', { optional: true }) !== 'production',
  };
}

/**
 * MongoDB persistence component. Import it in a service's root module and
 * register Mongo repositories with `getConnectionToken()`.
 */
export class MongoDatabaseModule {
  static forRoot(options: MongoDatabaseModuleOptions): DynamicModule {
    return MongooseModule.forRootAsync({
      useFactory: (config: ConfigService) => mongooseOptions(config, options),
      inject: [ConfigService],
    });
  }
}
