import { randomUUID } from 'crypto';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import type { KeyLike } from 'jose';
import {
  ACCESS_TOKEN_ALGORITHM,
  ACCESS_TOKEN_JWT_TYPE,
  AuthGuardTokens,
} from '@exodus/auth-guard';
import type { AuthGuardModuleOptions } from '@exodus/auth-guard';
import { AccountRole } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import type { ProviderMock } from './mocks';

export const TEST_JWT_ISSUER = 'exodus-auth';
export const TEST_JWT_AUDIENCE = 'exodus';
const TEST_KEY_ID = 'test-1';
const TOKEN_TTL = '15m';

export type TestAccessTokens = {
  /** Replaces `AuthGuardTokens.Options` so the guard trusts the test key, not a remote JWKS. */
  mock: ProviderMock;
  /** Signs a real ES256 access token, exactly as the auth service would. */
  sign(user: { id: ObjectId; roles?: AccountRole[] }): Promise<string>;
};

/**
 * For services that verify tokens with the auth service's JWKS (`forRemoteJwks`):
 * the spec signs tokens with a throwaway key pair and the guard verifies them
 * through the real `JwtAuthGuard` code path.
 */
export async function createTestAccessTokens(): Promise<TestAccessTokens> {
  const { privateKey, publicKey } = await generateKeyPair(ACCESS_TOKEN_ALGORITHM);
  const publicJwk = await exportJWK(publicKey as KeyLike);
  const options: AuthGuardModuleOptions = {
    keys: createLocalJWKSet({ keys: [{ ...publicJwk, kid: TEST_KEY_ID, alg: ACCESS_TOKEN_ALGORITHM }] }),
    issuer: TEST_JWT_ISSUER,
    audience: TEST_JWT_AUDIENCE,
  };

  return {
    mock: { type: AuthGuardTokens.Options, value: options },
    sign: ({ id, roles = [AccountRole.Member] }) =>
      new SignJWT({ sid: randomUUID(), roles, typ: 'access' })
        .setProtectedHeader({ alg: ACCESS_TOKEN_ALGORITHM, typ: ACCESS_TOKEN_JWT_TYPE, kid: TEST_KEY_ID })
        .setSubject(id.toString())
        .setIssuer(TEST_JWT_ISSUER)
        .setAudience(TEST_JWT_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(TOKEN_TTL)
        .sign(privateKey),
  };
}
