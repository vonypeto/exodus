import { Inject, Injectable, Logger } from '@nestjs/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import { DuplicateKeyError } from '@exodus/repository';
import {
  AccountDisabledError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
} from '@exodus/common';
import { Credential, CredentialStatus } from '../credential/repositories/credential.repository';
import type { CredentialRepository } from '../credential/repositories/credential.repository';
import type { LoginThrottler } from '../login-throttle/login-throttler';
import { PasswordHasher } from '@exodus/password-hasher';
import type { SessionRepository } from '../session/repositories/session.repository';
import type { Session } from '../session/repositories/session.repository';
import {
  createRefreshSecret,
  formatRefreshToken,
  hashRefreshSecret,
  parseRefreshToken,
  refreshSecretMatches,
} from '../token/refresh-token';
import { TokenService } from '../token/token.service';
import type { AuthSettings } from './libs/config';
import type {
  ClientInfo,
  LoginInput,
  CreateCredentialInput,
  Me,
  TokenPair,
} from './auth.types';
import { AuthTokens } from './libs/tokens';

/** Authentication use cases: login, refresh, logout, me; credentials come from the account projection. */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(AuthTokens.CredentialRepository)
    private readonly credentials: CredentialRepository,
    @Inject(AuthTokens.SessionRepository)
    private readonly sessions: SessionRepository,
    @Inject(AuthTokens.LoginThrottler)
    private readonly throttler: LoginThrottler,
    @Inject(AuthTokens.PasswordHasher)
    private readonly hasher: PasswordHasher,
    @Inject(AuthTokens.AuthSettings)
    private readonly settings: AuthSettings,
    private readonly tokens: TokenService
  ) {}

  /**
   * From `MemberAccountCreated` (account projection). Replays are fine: an existing
   * credential with the same id means "already applied".
   */
  async createCredential(input: CreateCredentialInput): Promise<void> {
    const now = new Date();
    try {
      await this.credentials.create({
        id: input.id,
        email: input.email,
        username: input.username,
        passwordHash: input.passwordHash,
        roles: input.roles,
        status: CredentialStatus.ACTIVE,
        createdAt: input.createdAt ?? now,
        updatedAt: now,
      });
    } catch (error) {
      if (!(error instanceof DuplicateKeyError)) throw error;
      if (!(await this.credentials.exists({ id: input.id }))) {
        // Another credential holds this email/username: the account side let a duplicate through.
        this.logger.error(`credential not created, identity already used: account=${input.id.toString()}`);
      }
    }
  }

  async login(input: LoginInput, client: ClientInfo): Promise<TokenPair> {
    const identifier = normalizeIdentifier(input.identifier);
    await this.throttler.assertAllowed(identifier);

    const credential = await this.findByIdentifier(identifier);
    const valid = credential
      ? await this.hasher.verify(input.password, credential.passwordHash)
      : await this.hasher.verifyDummy(input.password);

    if (!credential || !valid) {
      await this.throttler.registerFailure(identifier);
      throw new InvalidCredentialsError();
    }
    if (credential.status !== CredentialStatus.ACTIVE) throw new AccountDisabledError();

    await this.throttler.reset(identifier);
    await this.rehashIfNeeded(credential, input.password);
    return this.startSession(credential, client);
  }

  /** Rotates the refresh token. Re-using an old token revokes the whole session family. */
  async refresh(refreshToken: string, client: ClientInfo): Promise<TokenPair> {
    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) throw new InvalidRefreshTokenError();

    const session = await this.sessions.findById(parsed.sessionId);
    if (!session || !refreshSecretMatches(parsed.secret, session.secretHash)) {
      throw new InvalidRefreshTokenError();
    }
    if (session.revokedAt) {
      await this.revokeFamily(session.family, 'refresh token reuse detected');
      throw new InvalidRefreshTokenError();
    }
    if (session.expiresAt <= new Date()) throw new InvalidRefreshTokenError();

    const credential = await this.credentials.findById(session.account);
    if (credential?.status !== CredentialStatus.ACTIVE) {
      await this.revokeFamily(session.family, 'account not active');
      throw new AccountDisabledError();
    }

    const next = this.newSession(credential.id, client, session.family);
    // Compare-and-set: only one concurrent refresh can rotate this session.
    const rotated = await this.sessions.updateMany(
      { id: session.id, revokedAt: null },
      { revokedAt: new Date(), replacedBy: next.session.id }
    );
    if (rotated === 0) {
      await this.revokeFamily(session.family, 'concurrent refresh detected');
      throw new InvalidRefreshTokenError();
    }

    await this.sessions.create(next.session);
    return this.issueTokens(credential, next.session, next.secret);
  }

  async logout(sessionId: ObjectId): Promise<void> {
    await this.sessions.updateMany({ id: sessionId, revokedAt: null }, { revokedAt: new Date() });
  }

  async me(accountId: ObjectId): Promise<Me> {
    const credential = await this.credentials.findById(accountId);
    if (!credential) throw new InvalidCredentialsError();
    const { id, email, username, roles, status } = credential;
    return { id, email, username, roles, status };
  }

  /** Called when the account service reports a blocking status (suspended, deleted). */
  async disableAccount(accountId: ObjectId): Promise<void> {
    await this.credentials.updateById(accountId, {
      status: CredentialStatus.DISABLED,
      updatedAt: new Date(),
    });
    await this.sessions.updateMany({ account: accountId, revokedAt: null }, { revokedAt: new Date() });
  }

  async enableAccount(accountId: ObjectId): Promise<void> {
    await this.credentials.updateById(accountId, {
      status: CredentialStatus.ACTIVE,
      updatedAt: new Date(),
    });
  }

  // ---- helpers ---------------------------------------------------------------

  private findByIdentifier(identifier: string) {
    return identifier.includes('@')
      ? this.credentials.findOne({ email: identifier })
      : this.credentials.findOne({ username: identifier });
  }

  private async rehashIfNeeded(credential: Credential, password: string) {
    if (!this.hasher.needsRehash(credential.passwordHash)) return;
    await this.credentials.updateById(credential.id, {
      passwordHash: await this.hasher.hash(password),
      updatedAt: new Date(),
    });
  }

  private async startSession(credential: Credential, client: ClientInfo): Promise<TokenPair> {
    const { session, secret } = this.newSession(credential.id, client);
    await this.sessions.create(session);
    return this.issueTokens(credential, session, secret);
  }

  private newSession(account: ObjectId, client: ClientInfo, family?: ObjectId) {
    const id = ObjectId.generate(ObjectType.Session);
    const secret = createRefreshSecret();
    const now = new Date();
    const session: Session = {
      id,
      account,
      family: family ?? id,
      secretHash: hashRefreshSecret(secret),
      createdAt: now,
      expiresAt: new Date(now.getTime() + this.settings.refreshTokenTtlSeconds * 1000),
      ip: client.ip,
      userAgent: client.userAgent,
    };
    return { session, secret };
  }

  private async issueTokens(
    credential: Credential,
    session: Session,
    secret: string
  ): Promise<TokenPair> {
    const accessToken = await this.tokens.signAccessToken({
      sub: credential.id.toString(),
      sid: session.id.toString(),
      roles: credential.roles,
    });
    return {
      tokenType: 'Bearer',
      accessToken,
      expiresIn: this.tokens.accessTokenTtlSeconds,
      refreshToken: formatRefreshToken({ sessionId: session.id, secret }),
    };
  }

  private async revokeFamily(family: ObjectId, reason: string) {
    this.logger.warn(`revoking session family ${family.toString()}: ${reason}`);
    await this.sessions.updateMany({ family, revokedAt: null }, { revokedAt: new Date() });
  }
}

/** Emails and usernames are case-insensitive identifiers. */
function normalizeIdentifier(value: string) {
  return value.trim().toLowerCase();
}
