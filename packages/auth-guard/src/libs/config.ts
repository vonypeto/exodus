import { createRemoteJWKSet } from 'jose';
import type { JWTVerifyGetKey } from 'jose';
import { ConfigService } from '@exodus/config';

export type AuthGuardModuleOptions = {
  /** Resolves the verification key: `createRemoteJWKSet(url)` or `createLocalJWKSet(jwks)`. */
  keys: JWTVerifyGetKey;
  issuer: string;
  audience: string;
};

/** Signing algorithm for access tokens (shared by the signer and every verifier). */
export const ACCESS_TOKEN_ALGORITHM = 'ES256';
/** JOSE header `typ` of access tokens (RFC 9068); refresh tokens never carry it. */
export const ACCESS_TOKEN_JWT_TYPE = 'at+jwt';
/** Header carrying the shared secret on service-to-service routes. */
export const INTERNAL_API_KEY_HEADER = 'x-internal-api-key';

export const AuthGuardConfigKeys = {
  JwksUrl: 'AUTH_JWKS_URL',
  Issuer: 'AUTH_JWT_ISSUER',
  Audience: 'AUTH_JWT_AUDIENCE',
  InternalApiKey: 'INTERNAL_API_KEY',
} as const;

/** Options for services that verify tokens with the auth service's JWKS endpoint. */
export function remoteJwksOptions(config: ConfigService): AuthGuardModuleOptions {
  return {
    keys: createRemoteJWKSet(new URL(config.getString(AuthGuardConfigKeys.JwksUrl) as string)),
    issuer: config.getString(AuthGuardConfigKeys.Issuer) as string,
    audience: config.getString(AuthGuardConfigKeys.Audience) as string,
  };
}
