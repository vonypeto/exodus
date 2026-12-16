import { KeyObject } from 'crypto';
import { generateKeyPair } from 'jose';
import { InMemoryRepository } from '@exodus/repository';
import { Credential, CredentialStatus } from '../credential/repositories/credential.repository';
import { InMemoryLoginThrottler } from '../login-throttle/login-throttler';
import { PasswordHasher } from '../password/password-hasher';
import { Session } from '../session/repositories/session.repository';
import { TokenService } from '../token/token.service';
import { AuthService } from './auth.service';
import {
  IdentityTakenError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  TooManyAttemptsError,
} from '@exodus/common';

const client = { ip: '127.0.0.1', userAgent: 'jest' };
const PASSWORD = 'correct horse battery staple';

async function setup() {
  const credentials = new InMemoryRepository<Credential>(['email', 'username']);
  const sessions = new InMemoryRepository<Session>();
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
    new InMemoryLoginThrottler({ maxAttempts: 3, windowSeconds: 60 }),
    new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 }),
    { refreshTokenTtlSeconds: 3600 },
    tokens
  );
  return { auth, credentials, sessions };
}

const REGISTER_INPUT = { email: 'Ada@Example.com', username: 'Ada', password: PASSWORD };

/** Registers Ada and returns her first token pair. */
const register = async (auth: AuthService) => (await auth.register(REGISTER_INPUT, client)).tokens;

describe('AuthService', () => {
  test('register creates an ACTIVE credential and a token pair, and returns the identity for MemberRegistered', async () => {
    const { auth, credentials } = await setup();

    const registration = await auth.register(REGISTER_INPUT, client);

    const credential = await credentials.findOne({ email: 'ada@example.com' });
    expect(credential?.status).toBe(CredentialStatus.ACTIVE);
    expect(credential?.passwordHash).not.toContain(PASSWORD);
    expect(registration.account.equals(credential!.id)).toBe(true);
    expect(registration).toMatchObject({ email: 'ada@example.com', username: 'ada' });
    expect(registration.tokens).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
  });

  test('register rejects a taken email or username', async () => {
    const { auth } = await setup();
    await register(auth);

    await expect(register(auth)).rejects.toBeInstanceOf(IdentityTakenError);
  });

  test('cancelRegistration removes the credential, revokes its session, and frees the identity', async () => {
    const { auth, credentials, sessions } = await setup();
    const { account } = await auth.register(REGISTER_INPUT, client);

    await auth.cancelRegistration(account);

    expect(await credentials.count()).toBe(0);
    expect(await sessions.count({ revokedAt: null })).toBe(0);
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
