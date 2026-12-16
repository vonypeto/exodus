import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { jwtVerify } from 'jose';
import { ObjectId } from '@exodus/object-id';
import { AccountRole } from '@exodus/common';
import { IS_PUBLIC, REQUIRED_ROLES } from './decorators';
import { ACCESS_TOKEN_ALGORITHM, ACCESS_TOKEN_JWT_TYPE } from './config';
import type { AuthGuardModuleOptions } from './config';
import { AuthGuardTokens } from './tokens';
import type { AccessTokenClaims, AuthUser } from './types';

const BEARER_PREFIX = 'Bearer ';

/**
 * Verifies the `Authorization: Bearer <access token>` header against the auth
 * service's public keys and enforces `@Roles()`. Refresh tokens are rejected.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AuthGuardTokens.Options)
    private readonly options: AuthGuardModuleOptions
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const user = await this.authenticate(request.header('authorization'));
    request.user = user;

    const required = this.reflector.getAllAndOverride<AccountRole[]>(REQUIRED_ROLES, targets);
    if (required?.length && !required.some((role) => user.roles.includes(role))) {
      throw new ForbiddenException('insufficient role');
    }
    return true;
  }

  private async authenticate(header: string | undefined): Promise<AuthUser> {
    if (!header?.startsWith(BEARER_PREFIX)) {
      throw new UnauthorizedException('missing bearer token');
    }
    try {
      const { payload } = await jwtVerify<AccessTokenClaims>(
        header.slice(BEARER_PREFIX.length),
        this.options.keys,
        {
          issuer: this.options.issuer,
          audience: this.options.audience,
          algorithms: [ACCESS_TOKEN_ALGORITHM],
          typ: ACCESS_TOKEN_JWT_TYPE,
        }
      );
      if (payload.typ !== 'access') throw new Error('not an access token');
      return {
        id: ObjectId.from(payload.sub),
        roles: payload.roles ?? [],
        sessionId: payload.sid,
      };
    } catch {
      throw new UnauthorizedException('invalid or expired token');
    }
  }
}
