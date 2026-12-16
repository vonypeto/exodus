import { faker } from '@faker-js/faker';
import { ObjectId } from '@exodus/object-id';
import type { Session } from '../../src/features/session/repositories/session.repository';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function generateSession(account: ObjectId, overrides: Partial<Session> = {}): Session {
  const now = new Date();
  return {
    id: ObjectId.generate(),
    account,
    family: ObjectId.generate(),
    secretHash: faker.string.hexadecimal({ length: 64, prefix: '' }),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    createdAt: now,
    ...overrides,
  };
}
