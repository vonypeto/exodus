import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { ObjectId } from '@exodus/object-id';

const SECRET_BYTES = 32;
const SEPARATOR = '.';

/** Opaque refresh token: `<session id>.<random secret>`; only a hash of the secret is stored. */
export type RefreshToken = { sessionId: ObjectId; secret: string };

export function createRefreshSecret(): string {
  return randomBytes(SECRET_BYTES).toString('base64url');
}

export function formatRefreshToken({ sessionId, secret }: RefreshToken): string {
  return `${sessionId.toString()}${SEPARATOR}${secret}`;
}

export function parseRefreshToken(token: string): RefreshToken | null {
  const [id, secret, ...rest] = token.split(SEPARATOR);
  if (!id || !secret || rest.length > 0) return null;
  try {
    return { sessionId: ObjectId.from(id), secret };
  } catch {
    return null;
  }
}

export function hashRefreshSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export function refreshSecretMatches(secret: string, storedHash: string): boolean {
  const actual = Buffer.from(hashRefreshSecret(secret), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
