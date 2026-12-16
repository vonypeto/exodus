import { faker } from '@faker-js/faker';
import { AccountRole } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { Credential, CredentialStatus } from '../../src/features/credential/repositories/credential.repository';

export function generateCredential(overrides: Partial<Credential> = {}): Credential {
  const suffix = faker.string.alphanumeric(8).toLowerCase();
  const now = new Date();
  return {
    id: ObjectId.generate(),
    email: `user.${suffix}@example.com`,
    username: `user_${suffix}`,
    passwordHash: 'scrypt$1024$8$1$c2FsdA==$aGFzaA==',
    status: CredentialStatus.ACTIVE,
    roles: [AccountRole.Member],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
