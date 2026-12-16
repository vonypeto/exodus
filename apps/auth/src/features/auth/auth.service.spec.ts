import { KeyObject } from 'crypto';
import { generateKeyPair } from 'jose';
import { ObjectId } from '@exodus/object-id';
import { InMemoryRepository } from '@exodus/repository';
import { Credential, CredentialStatus } from '../credential/repositories/credential.repository';
import { InMemoryLoginThrottler } from '../login-throttle/login-throttler';
import { PasswordHasher } from '@exodus/password-hasher';
import { Session } from '../session/repositories/session.repository';
import { TokenService } from '../token/token.service';
import { AuthService } from './auth.service';
import {
  AccountRole,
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
    hasher,
    { refreshTokenTtlSeconds: 3600 },
    tokens
  );
  return { auth, credentials, sessions };
}

const hasher = new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 });

/** Ada's credential, as the account projection creates it from `MemberAccountCreated`. */
async function createAda(auth: AuthService) {
  const input = {
    id: ObjectId.generate(),
    email: 'ada@example.com',
    username: 'ada',
    roles: [AccountRole.Member],
    passwordHash: await hasher.hash(PASSWORD),
  };
  await auth.createCredential(input);
  return input;
}

async function register(auth: AuthService) {
  await createAda(auth);
  return auth.login({ identifier: 'ada', password: PASSWORD }, client);
}

describe('AuthService', () => {
  test('createCredential stores an ACTIVE credential; replaying it changes nothing', async () => {
    const { auth, credentials } = await setup();

    const ada = await createAda(auth);
    await auth.createCredential(ada);

    expect(await credentials.count()).toBe(1);
    const credential = await credentials.findById(ada.id);
    expect(credential).toMatchObject({ email: 'ada@example.com', status: CredentialStatus.ACTIVE });
  });

  test('createCredential does not throw when another account already uses the identity', async () => {
    const { auth, credentials } = await setup();
    const ada = await createAda(auth);

    await expect(auth.createCredential({ ...ada, id: ObjectId.generate() })).resolves.toBeUndefined();
    expect(await credentials.count()).toBe(1);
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
