import { AccountRole } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import type { PasswordHasher } from '@exodus/password-hasher';
import { AuthService } from '../../src/features/auth/auth.service';
import type { TokenPair } from '../../src/features/auth/auth.types';
import { AuthTokens } from '../../src/features/auth/libs/tokens';
import type { Fixture } from '../app/fixture';
import { UserInput, generateUserInput } from './generate-user-input';

const OK = 200;

/**
 * A member as the account projection creates them (from `MemberAccountCreated`),
 * signed in through the real HTTP API.
 */
export async function generateSignedInUser(
  fixture: Pick<Fixture, 'module' | 'request'>,
  overrides: Partial<UserInput> = {}
): Promise<{ id: ObjectId; input: UserInput; tokens: TokenPair }> {
  const input = generateUserInput(overrides);
  const id = ObjectId.generate(ObjectType.Account);
  const hasher = fixture.module.get<PasswordHasher>(AuthTokens.PasswordHasher);
  await fixture.module.get(AuthService).createCredential({
    id,
    email: input.email.toLowerCase(),
    username: input.username.toLowerCase(),
    roles: [AccountRole.Member],
    passwordHash: await hasher.hash(input.password),
  });

  const response = await fixture.request
    .post('/auth/login')
    .send({ identifier: input.username, password: input.password });
  if (response.status !== OK) {
    throw new Error(`login failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return { id, input, tokens: response.body as TokenPair };
}
