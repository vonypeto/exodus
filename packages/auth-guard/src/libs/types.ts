import type { JWTVerifyGetKey } from 'jose';
import { ObjectId } from '@exodus/object-id';
import { AccountRole } from '@exodus/common';

/** The authenticated caller, attached to the request by `JwtAuthGuard`. */
export type AuthUser = {
  id: ObjectId;
  roles: AccountRole[];
  sessionId: string;
};

/** Claims carried by an access token issued by the auth service. */
export type AccessTokenClaims = {
  sub: string;
  sid: string;
  roles: AccountRole[];
  typ: 'access';
};

export type AuthGuardModuleOptions = {
  /** Resolves the verification key: `createRemoteJWKSet(url)` or `createLocalJWKSet(jwks)`. */
  keys: JWTVerifyGetKey;
  issuer: string;
  audience: string;
};

export const AuthGuardTokens = {
  Options: Symbol('AuthGuardModuleOptions'),
};

export const ACCESS_TOKEN_ALGORITHM = 'ES256';
export const INTERNAL_API_KEY_HEADER = 'x-internal-api-key';
