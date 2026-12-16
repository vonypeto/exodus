import { faker } from '@faker-js/faker';
import { AccountRole, AccountStatus, AccountType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import type {
  Account,
  RegisterMemberInput,
} from '../../src/features/account/repositories/account.repository';

/** A read-model row, for specs that seed the projection's output directly. */
export function generateAccount(overrides: Partial<Account> = {}): Account {
  const suffix = faker.string.alphanumeric(8).toLowerCase();
  const now = new Date();
  return {
    id: ObjectId.generate(ObjectType.Account),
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

export function generateRegisterMemberInput(overrides: Partial<RegisterMemberInput> = {}): RegisterMemberInput {
  const suffix = faker.string.alphanumeric(8).toLowerCase();
  return {
    email: `user.${suffix}@example.com`,
    username: `user_${suffix}`,
    password: `password-${suffix}-long`,
    ...overrides,
  };
}
