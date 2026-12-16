import { Logger } from '@nestjs/common';
import { KeyObject } from 'crypto';
import { generateKeyPair, importPKCS8 } from 'jose';
import { ACCESS_TOKEN_ALGORITHM } from '@exodus/auth-guard';
import { ConfigService } from '@exodus/config';

export type TokenServiceOptions = {
  privateKey: KeyObject;
  keyId: string;
  issuer: string;
  audience: string;
  accessTokenTtlSeconds: number;
};

export const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const DEFAULT_KEY_ID = 'auth-1';

export const TokenConfigKeys = {
  PrivateKey: 'AUTH_JWT_PRIVATE_KEY',
  KeyId: 'AUTH_JWT_KEY_ID',
  Issuer: 'AUTH_JWT_ISSUER',
  Audience: 'AUTH_JWT_AUDIENCE',
  AccessTokenTtlSeconds: 'AUTH_ACCESS_TOKEN_TTL_SECONDS',
} as const;

/**
 * Reads `AUTH_JWT_PRIVATE_KEY` (PKCS#8 PEM) and the token settings.
 * In development an ephemeral key is generated; production requires the key.
 */
export async function tokenServiceOptionsFromConfig(
  config: ConfigService
): Promise<TokenServiceOptions> {
  const pem = config.getString(TokenConfigKeys.PrivateKey, { optional: true });
  const production = config.getString('NODE_ENV', { optional: true }) === 'production';
  if (!pem && production) throw new Error(`${TokenConfigKeys.PrivateKey} is required in production`);

  // jose returns WebCrypto CryptoKeys; the token service works with Node KeyObjects.
  let privateKey: KeyObject;
  if (pem) {
    privateKey = KeyObject.from(
      await importPKCS8(pem.replace(/\\n/g, '\n'), ACCESS_TOKEN_ALGORITHM, { extractable: true })
    );
  } else {
    new Logger('TokenConfig').warn(`${TokenConfigKeys.PrivateKey} not set: using an ephemeral key`);
    privateKey = KeyObject.from(
      (await generateKeyPair(ACCESS_TOKEN_ALGORITHM, { extractable: true })).privateKey
    );
  }

  return {
    privateKey,
    keyId: config.getString(TokenConfigKeys.KeyId, { optional: true }) ?? DEFAULT_KEY_ID,
    issuer: config.getString(TokenConfigKeys.Issuer) as string,
    audience: config.getString(TokenConfigKeys.Audience) as string,
    accessTokenTtlSeconds:
      config.getPositiveInteger(TokenConfigKeys.AccessTokenTtlSeconds, { optional: true }) ??
      DEFAULT_ACCESS_TOKEN_TTL_SECONDS,
  };
}
