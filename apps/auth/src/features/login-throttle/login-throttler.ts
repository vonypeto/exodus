import Redis from 'ioredis';
import { TooManyAttemptsError } from '../auth/libs/errors';

export type ThrottleSettings = { maxAttempts: number; windowSeconds: number };

export const DEFAULT_THROTTLE: ThrottleSettings = { maxAttempts: 5, windowSeconds: 15 * 60 };

/** Limits failed sign-in attempts per identifier (brute-force protection). */
export interface LoginThrottler {
  /** Throws `TooManyAttemptsError` when the key is locked out. */
  assertAllowed(key: string): Promise<void>;
  registerFailure(key: string): Promise<void>;
  reset(key: string): Promise<void>;
}

/** Shared across instances: fixed window counter in Redis. */
export class RedisLoginThrottler implements LoginThrottler {
  constructor(
    private readonly redis: Redis,
    private readonly settings: ThrottleSettings = DEFAULT_THROTTLE
  ) {}

  async assertAllowed(key: string) {
    const attempts = Number(await this.redis.get(this.redisKey(key)));
    if (attempts >= this.settings.maxAttempts) {
      const ttl = await this.redis.ttl(this.redisKey(key));
      throw new TooManyAttemptsError(Math.max(ttl, 1));
    }
  }

  async registerFailure(key: string) {
    const redisKey = this.redisKey(key);
    const attempts = await this.redis.incr(redisKey);
    if (attempts === 1) await this.redis.expire(redisKey, this.settings.windowSeconds);
  }

  async reset(key: string) {
    await this.redis.del(this.redisKey(key));
  }

  private redisKey(key: string) {
    return `auth:login-failures:${key}`;
  }
}

/** Single-process implementation for tests and local prototyping. */
export class InMemoryLoginThrottler implements LoginThrottler {
  private readonly failures = new Map<string, { count: number; expiresAt: number }>();

  constructor(private readonly settings: ThrottleSettings = DEFAULT_THROTTLE) {}

  async assertAllowed(key: string) {
    const entry = this.current(key);
    if (entry && entry.count >= this.settings.maxAttempts) {
      throw new TooManyAttemptsError(Math.ceil((entry.expiresAt - Date.now()) / 1000));
    }
  }

  async registerFailure(key: string) {
    const entry = this.current(key) ?? {
      count: 0,
      expiresAt: Date.now() + this.settings.windowSeconds * 1000,
    };
    this.failures.set(key, { ...entry, count: entry.count + 1 });
  }

  async reset(key: string) {
    this.failures.delete(key);
  }

  private current(key: string) {
    const entry = this.failures.get(key);
    if (entry && entry.expiresAt <= Date.now()) {
      this.failures.delete(key);
      return undefined;
    }
    return entry;
  }
}
