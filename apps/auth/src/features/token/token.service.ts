import { createPublicKey, randomUUID } from 'crypto';
import {
  JSONWebKeySet,
  JWK,
  JWTVerifyGetKey,
  SignJWT,
  createLocalJWKSet,
  exportJWK,
} from 'jose';
import { ConfigService } from '@exodus/config';
import { ACCESS_TOKEN_ALGORITHM, ACCESS_TOKEN_JWT_TYPE } from '@exodus/auth-guard';
import type { AccessTokenClaims } from '@exodus/auth-guard';
import { tokenServiceOptionsFromConfig } from './libs/config';
import type { TokenServiceOptions } from './libs/config';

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

  /** Builds the service from configuration (see `libs/config.ts`). */
  static async fromConfig(config: ConfigService): Promise<TokenService> {
    return TokenService.create(await tokenServiceOptionsFromConfig(config));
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
        typ: ACCESS_TOKEN_JWT_TYPE,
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
