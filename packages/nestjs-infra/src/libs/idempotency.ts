import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
  SetMetadata,
  UseInterceptors,
  applyDecorators,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Joser } from '@scaleforge/joser';
import type { Request } from 'express';
import Redis from 'ioredis';
import { Redlock } from '@sesamecare-oss/redlock';
import { from, lastValueFrom, Observable } from 'rxjs';
import { idempotency } from '@exodus/idempotency';
import { InfraTokens } from './tokens';

const IDEMPOTENCY_KEY = Symbol('IdempotencyKey');

export type IdempotencyKeyFn = (request: Request) => string | undefined;

/**
 * Makes a route idempotent: concurrent or repeated requests with the same key
 * get the first result (cached in Redis, serialised with Joser).
 *
 * Requires `RedisModule.forRoot()` in the application module.
 *
 * @example
 * \@Post()
 * \@Idempotent((req) => req.header('idempotency-key'))
 */
export function Idempotent(keyFn: IdempotencyKeyFn) {
  return applyDecorators(
    SetMetadata(IDEMPOTENCY_KEY, keyFn),
    UseInterceptors(IdempotencyInterceptor)
  );
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @Inject(InfraTokens.Redis) private readonly redis: Redis,
    @Inject(InfraTokens.Redlock) private readonly redlock: Redlock,
    private readonly joser: Joser
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const keyFn = this.reflector.get<IdempotencyKeyFn>(
      IDEMPOTENCY_KEY,
      context.getHandler()
    );
    const request = context.switchToHttp().getRequest<Request>();
    const key = keyFn?.(request);
    if (!key) return next.handle();

    const scopedKey = `idempotency:${request.method}:${request.route?.path ?? request.path}:${key}`;
    const run = idempotency(this.redis, this.redlock, this.joser);
    return from(run(scopedKey, () => lastValueFrom(next.handle())));
  }
}
