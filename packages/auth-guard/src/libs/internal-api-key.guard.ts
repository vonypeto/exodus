import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import { ConfigService } from '@exodus/config';
import { INTERNAL_API_KEY_HEADER } from './types';

/**
 * Protects service-to-service routes (`/internal/*`) with a shared key from
 * `INTERNAL_API_KEY`. Combine with network policies; never expose publicly.
 */
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const provided = Buffer.from(request.header(INTERNAL_API_KEY_HEADER) ?? '');
    const expected = Buffer.from(this.config.getString('INTERNAL_API_KEY') ?? '');
    const valid =
      expected.length > 0 &&
      provided.length === expected.length &&
      timingSafeEqual(provided, expected);
    if (!valid) throw new UnauthorizedException('invalid internal api key');
    return true;
  }
}
