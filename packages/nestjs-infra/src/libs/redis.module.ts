import {
  DynamicModule,
  Inject,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Joser } from '@scaleforge/joser';
import Redis from 'ioredis';
import { Redlock } from '@sesamecare-oss/redlock';
import { ConfigService } from '@exodus/config';
import {
  REDLOCK_SETTINGS,
  RedisConfigKeys,
  connectRedis,
  redlockClients,
} from './config/redis.config';
import { InfraTokens } from './tokens';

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
            connectRedis(config.getString(RedisConfigKeys.Endpoint) as string, config),
          inject: [ConfigService],
        },
        {
          provide: InfraTokens.Redlock,
          useFactory: (config: ConfigService) =>
            new Redlock(redlockClients(config), REDLOCK_SETTINGS),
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
