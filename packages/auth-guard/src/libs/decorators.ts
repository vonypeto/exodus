import {
  ExecutionContext,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { AccountRole } from '@exodus/common';
import { IS_PUBLIC_ROUTE, Public } from '@exodus/nestjs-infra';
import type { AuthUser } from './types';

export const IS_PUBLIC = IS_PUBLIC_ROUTE;
export const REQUIRED_ROLES = Symbol('RequiredRoles');

/** Skips `JwtAuthGuard` for a route or controller (re-exported from nestjs-infra). */
export { Public };

/** Requires at least one of the given roles. */
export const Roles = (...roles: AccountRole[]) =>
  SetMetadata(REQUIRED_ROLES, roles);

/** Injects the authenticated caller: `me(@CurrentUser() user: AuthUser)`. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<{ user: AuthUser }>().user
);
