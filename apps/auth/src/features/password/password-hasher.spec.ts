import { PasswordHasher } from './password-hasher';

// Low cost parameters keep the test fast; production uses DEFAULT_SCRYPT_PARAMS.
const FAST = { N: 2 ** 10, r: 8, p: 1 };

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher(FAST);

  test('verifies the right password and rejects a wrong one', async () => {
    const hash = await hasher.hash('correct horse battery staple');

    expect(hash).toMatch(/^scrypt\$1024\$8\$1\$/);
    expect(await hasher.verify('correct horse battery staple', hash)).toBe(true);
    expect(await hasher.verify('wrong password', hash)).toBe(false);
  });

  test('salts every hash', async () => {
    expect(await hasher.hash('same')).not.toEqual(await hasher.hash('same'));
  });

  test('rejects malformed hashes and flags weaker parameters for rehash', async () => {
    expect(await hasher.verify('x', 'not-a-hash')).toBe(false);
    expect(new PasswordHasher({ ...FAST, N: 2 ** 12 }).needsRehash(await hasher.hash('x'))).toBe(true);
  });
});
