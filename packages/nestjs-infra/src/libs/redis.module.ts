import {
  DynamicModule,
  Inject,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Joser } from '@scaleforge/joser';
import Redis from 'ioredis';
import Redlock from 'redlock';
import { ConfigService } from '@exodus/config';
import { InfraTokens } from './tokens';

function connectRedis(endpoint: string, config: ConfigService) {
  return new Redis(endpoint, {
    username: config.getString('REDIS_USERNAME', { optional: true }),
    password: config.getString('REDIS_PASSWORD', { optional: true }),
    enableReadyCheck: true,
    lazyConnect: false,
    maxRetriesPerRequest: 3,
  });
}

/**
 * Redis component: one data client (`InfraTokens.Redis`) and a Redlock
 * instance (`InfraTokens.Redlock`) over `REDLOCK_REDIS_ENDPOINTS`.
 */
@Module({})
export class RedisModule implements OnApplicationShutdown {
  constructor(
    @Inject(InfraTokens.Redis) private readonly redis: Redis,
    @Inject(InfraTokens.Redlock) private readonly redlock: Redlock
  ) {}

  static forRoot(): DynamicModule {
    return {
      global: true,
      module: RedisModule,
      providers: [
        {
          provide: InfraTokens.Redis,
          useFactory: (config: ConfigService) =>
            connectRedis(config.getString('REDIS_ENDPOINT'), config),
          inject: [ConfigService],
        },
        {
          provide: InfraTokens.Redlock,
          useFactory: (config: ConfigService) =>
            new Redlock(
              config
                .getString('REDLOCK_REDIS_ENDPOINTS')
                .split(',')
                .map((endpoint) => connectRedis(endpoint.trim(), config)),
              {
                automaticExtensionThreshold: 250,
                retryCount: 10,
                driftFactor: 0.01,
                retryDelay: 200,
                retryJitter: 200,
              }
            ),
          inject: [ConfigService],
        },
        { provide: Joser, useFactory: () => new Joser() },
      ],
      exports: [InfraTokens.Redis, InfraTokens.Redlock, Joser],
    };
  }

  async onApplicationShutdown() {
    await Promise.allSettled([this.redis.quit(), this.redlock.quit()]);
  }
}
