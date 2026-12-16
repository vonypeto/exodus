import { PasswordHasher } from './password-hasher';
import { DEFAULT_SCRYPT_PARAMS } from './config';

// Low cost parameters keep the test fast; production uses DEFAULT_SCRYPT_PARAMS.
const FAST = { N: 2 ** 10, r: 8, p: 1 };
// Parameters of hashes stored before the switch to 32 MiB per hash.
const PREVIOUS_DEFAULT = { N: 2 ** 17, r: 8, p: 1 };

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

  test('defaults to OWASP N=2^15, r=8, p=3 (32 MiB per hash)', async () => {
    expect(DEFAULT_SCRYPT_PARAMS).toEqual({ N: 2 ** 15, r: 8, p: 3 });
    expect(await new PasswordHasher().hash('x')).toMatch(/^scrypt\$32768\$8\$3\$/);
  });

  test('a hash stored with the previous default (N=2^17, p=1) still verifies and is upgraded', async () => {
    const stored = await new PasswordHasher(PREVIOUS_DEFAULT).hash('correct horse battery staple');
    const current = new PasswordHasher();

    expect(await current.verify('correct horse battery staple', stored)).toBe(true);
    expect(await current.verify('wrong password', stored)).toBe(false);
    expect(current.needsRehash(stored)).toBe(true);
    expect(current.needsRehash(await current.hash('x'))).toBe(false);
  });
});
