import { Logger } from '@nestjs/common';
import { KeyObject, createPublicKey, randomUUID } from 'crypto';
import {
  JSONWebKeySet,
  JWK,
  JWTVerifyGetKey,
  SignJWT,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  importPKCS8,
} from 'jose';
import { ConfigService } from '@exodus/config';
import { ACCESS_TOKEN_ALGORITHM, AccessTokenClaims } from '@exodus/auth-guard';

export type TokenServiceOptions = {
  privateKey: KeyObject;
  keyId: string;
  issuer: string;
  audience: string;
  accessTokenTtlSeconds: number;
};

const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const ACCESS_TOKEN_TYPE = 'at+jwt';

/**
 * Signs access tokens (ES256) and publishes the public key as a JWKS so other
 * services can verify tokens without being able to mint them.
 */
export class TokenService {
  private readonly jwks: JSONWebKeySet;

  private constructor(
    private readonly options: TokenServiceOptions,
    publicJwk: JWK
  ) {
    this.jwks = {
      keys: [{ ...publicJwk, kid: options.keyId, alg: ACCESS_TOKEN_ALGORITHM, use: 'sig' }],
    };
  }

  static async create(options: TokenServiceOptions): Promise<TokenService> {
    const publicJwk = await exportJWK(createPublicKey(options.privateKey));
    return new TokenService(options, publicJwk);
  }

  /** Reads `AUTH_JWT_PRIVATE_KEY` (PKCS#8 PEM); generates an ephemeral key in development. */
  static async fromConfig(config: ConfigService): Promise<TokenService> {
    const pem = config.getString('AUTH_JWT_PRIVATE_KEY', { optional: true });
    const production = config.getString('NODE_ENV', { optional: true }) === 'production';
    if (!pem && production) throw new Error('AUTH_JWT_PRIVATE_KEY is required in production');

    let privateKey: KeyObject;
    if (pem) {
      privateKey = (await importPKCS8(pem.replace(/\\n/g, '\n'), ACCESS_TOKEN_ALGORITHM)) as KeyObject;
    } else {
      new Logger(TokenService.name).warn('AUTH_JWT_PRIVATE_KEY not set: using an ephemeral key');
      privateKey = (await generateKeyPair(ACCESS_TOKEN_ALGORITHM)).privateKey as KeyObject;
    }

    return TokenService.create({
      privateKey,
      keyId: config.getString('AUTH_JWT_KEY_ID', { optional: true }) ?? 'auth-1',
      issuer: config.getString('AUTH_JWT_ISSUER') as string,
      audience: config.getString('AUTH_JWT_AUDIENCE') as string,
      accessTokenTtlSeconds:
        config.getNumber('AUTH_ACCESS_TOKEN_TTL_SECONDS', { optional: true }) ??
        DEFAULT_ACCESS_TOKEN_TTL_SECONDS,
    });
  }

  get accessTokenTtlSeconds() {
    return this.options.accessTokenTtlSeconds;
  }

  get issuer() {
    return this.options.issuer;
  }

  get audience() {
    return this.options.audience;
  }

  publicJwks(): JSONWebKeySet {
    return this.jwks;
  }

  /** Key resolver for verifying tokens inside the auth service itself. */
  localKeySet(): JWTVerifyGetKey {
    return createLocalJWKSet(this.jwks);
  }

  async signAccessToken(claims: Omit<AccessTokenClaims, 'typ'>): Promise<string> {
    return new SignJWT({ sid: claims.sid, roles: claims.roles, typ: 'access' })
      .setProtectedHeader({
        alg: ACCESS_TOKEN_ALGORITHM,
        kid: this.options.keyId,
        typ: ACCESS_TOKEN_TYPE,
      })
      .setSubject(claims.sub)
      .setIssuer(this.options.issuer)
      .setAudience(this.options.audience)
      .setIssuedAt()
      .setJti(randomUUID())
      .setExpirationTime(`${this.options.accessTokenTtlSeconds}s`)
      .sign(this.options.privateKey);
  }
}
