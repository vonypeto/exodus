import { faker } from '@faker-js/faker';
import { AccountRole, AccountStatus, AccountType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import type { Account } from '../../src/features/account/repositories/account.repository';

/** A read-model row, for specs that seed the projection's output directly. */
export function generateAccount(overrides: Partial<Account> = {}): Account {
  const suffix = faker.string.alphanumeric(8).toLowerCase();
  const now = new Date();
  return {
    id: ObjectId.generate(),
    email: `user.${suffix}@example.com`,
    username: `user_${suffix}`,
    type: AccountType.Member,
    roles: [AccountRole.Member],
    status: AccountStatus.ACTIVE,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** Body of `POST /internal/accounts`, as the auth service sends it. */
export function generateCreateAccountInput() {
  const suffix = faker.string.alphanumeric(8).toLowerCase();
  return {
    id: ObjectId.generate().toString(),
    email: `user.${suffix}@example.com`,
    username: `user_${suffix}`,
  };
}
