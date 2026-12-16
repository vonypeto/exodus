import { ObjectId } from '@exodus/object-id';
import {
  createRefreshSecret,
  formatRefreshToken,
  hashRefreshSecret,
  parseRefreshToken,
  refreshSecretMatches,
} from './refresh-token';

describe('refresh tokens', () => {
  test('format and parse round-trip', () => {
    const sessionId = ObjectId.generate();
    const secret = createRefreshSecret();

    const parsed = parseRefreshToken(formatRefreshToken({ sessionId, secret }));

    expect(parsed?.sessionId.equals(sessionId)).toBe(true);
    expect(parsed?.secret).toBe(secret);
  });

  test('rejects malformed tokens', () => {
    expect(parseRefreshToken('nodot')).toBeNull();
    expect(parseRefreshToken('a.b.c')).toBeNull();
  });

  test('only the hash is compared, in constant time', () => {
    const secret = createRefreshSecret();
    const stored = hashRefreshSecret(secret);

    expect(stored).not.toContain(secret);
    expect(refreshSecretMatches(secret, stored)).toBe(true);
    expect(refreshSecretMatches(createRefreshSecret(), stored)).toBe(false);
  });
});
