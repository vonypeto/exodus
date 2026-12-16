import { faker } from '@faker-js/faker';

export type RegisterInput = { email: string; username: string; password: string };

/** A unique, valid registration body, so specs never depend on each other's data. */
export function generateRegisterInput(overrides: Partial<RegisterInput> = {}): RegisterInput {
  const suffix = faker.string.alphanumeric(8).toLowerCase();
  return {
    email: `user.${suffix}@example.com`,
    username: `user_${suffix}`,
    password: faker.internet.password({ length: 20 }),
    ...overrides,
  };
}
