import { KeyObject } from 'crypto';
import { generateKeyPair } from 'jose';
import { InMemoryRepository } from '@exodus/repository';
import { AccountClient, CreateAccountRequest } from '../account-client/account-client';
import { Credential, CredentialStatus } from '../credential/repositories/credential.repository';
import { InMemoryLoginThrottler } from '../login-throttle/login-throttler';
import { PasswordHasher } from '../password/password-hasher';
import { Session } from '../session/repositories/session.repository';
import { TokenService } from '../token/token.service';
import { AuthService } from './auth.service';
import {
  AccountServiceUnavailableError,
  IdentityTakenError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  TooManyAttemptsError,
} from '@exodus/common';

class FakeAccountClient implements AccountClient {
  readonly created: CreateAccountRequest[] = [];
  failNext = false;

  async createMemberAccount(request: CreateAccountRequest) {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('account service down');
    }
    this.created.push(request);
  }
}

const client = { ip: '127.0.0.1', userAgent: 'jest' };
const PASSWORD = 'correct horse battery staple';

async function setup() {
  const credentials = new InMemoryRepository<Credential>(['email', 'username']);
  const sessions = new InMemoryRepository<Session>();
  const accountClient = new FakeAccountClient();
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  const tokens = await TokenService.create({
    privateKey: KeyObject.from(privateKey),
    keyId: 'test',
    issuer: 'exodus-auth',
    audience: 'exodus',
    accessTokenTtlSeconds: 900,
  });
  const auth = new AuthService(
    credentials,
    sessions,
    accountClient,
    new InMemoryLoginThrottler({ maxAttempts: 3, windowSeconds: 60 }),
    new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 }),
    { refreshTokenTtlSeconds: 3600 },
    tokens
  );
  return { auth, credentials, sessions, accountClient };
}

const register = (auth: AuthService) =>
  auth.register({ email: 'Ada@Example.com', username: 'Ada', password: PASSWORD }, client);

describe('AuthService', () => {
  test('register creates an ACTIVE credential, the account, and a token pair', async () => {
    const { auth, credentials, accountClient } = await setup();

    const tokens = await register(auth);

    const credential = await credentials.findOne({ email: 'ada@example.com' });
    expect(credential?.status).toBe(CredentialStatus.ACTIVE);
    expect(credential?.passwordHash).not.toContain(PASSWORD);
    expect(accountClient.created[0]?.id.equals(credential!.id)).toBe(true);
    expect(tokens).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
  });

  test('register rejects a taken email or username', async () => {
    const { auth } = await setup();
    await register(auth);

    await expect(register(auth)).rejects.toBeInstanceOf(IdentityTakenError);
  });

  test('register rolls back the credential when the account service fails', async () => {
    const { auth, credentials, accountClient } = await setup();
    accountClient.failNext = true;

    await expect(register(auth)).rejects.toBeInstanceOf(AccountServiceUnavailableError);
    expect(await credentials.count()).toBe(0);

    await expect(register(auth)).resolves.toBeDefined();
  });

  test('login accepts email or username (case-insensitive)', async () => {
    const { auth } = await setup();
    await register(auth);

    await expect(auth.login({ identifier: 'ADA@example.com', password: PASSWORD }, client)).resolves.toBeDefined();
    await expect(auth.login({ identifier: 'ada', password: PASSWORD }, client)).resolves.toBeDefined();
  });

  test('login throttles repeated failures', async () => {
    const { auth } = await setup();
    await register(auth);
    const wrong = { identifier: 'ada', password: 'wrong password!!' };

    for (let attempt = 0; attempt < 3; attempt++) {
      await expect(auth.login(wrong, client)).rejects.toBeInstanceOf(InvalidCredentialsError);
    }
    await expect(auth.login({ identifier: 'ada', password: PASSWORD }, client)).rejects.toBeInstanceOf(
      TooManyAttemptsError
    );
  });

  test('refresh rotates the token; reusing the old one revokes the whole family', async () => {
    const { auth, sessions } = await setup();
    const first = await register(auth);

    const second = await auth.refresh(first.refreshToken, client);
    expect(second.refreshToken).not.toEqual(first.refreshToken);

    await expect(auth.refresh(first.refreshToken, client)).rejects.toBeInstanceOf(
      InvalidRefreshTokenError
    );
    await expect(auth.refresh(second.refreshToken, client)).rejects.toBeInstanceOf(
      InvalidRefreshTokenError
    );
    expect(await sessions.count({ revokedAt: null })).toBe(0);
  });

  test('disableAccount blocks login and revokes sessions', async () => {
    const { auth, credentials, sessions } = await setup();
    await register(auth);
    const credential = await credentials.findOne({ username: 'ada' });

    await auth.disableAccount(credential!.id);

    expect(await sessions.count({ revokedAt: null })).toBe(0);
    await expect(auth.login({ identifier: 'ada', password: PASSWORD }, client)).rejects.toThrow(
      'account is disabled'
    );
  });
});
