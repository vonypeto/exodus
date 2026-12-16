import '../setup';
import { AccountRole, AccountStatus, EventType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import type { PasswordHasher } from '@exodus/password-hasher';
import { MemberAccountCreatedEventHandler } from '../../src/apps/account-projection/handlers/member-account-created.handler';
import { MemberAccountStatusChangedEventHandler } from '../../src/apps/account-projection/handlers/member-account-status-changed.handler';
import { AuthService } from '../../src/features/auth/auth.service';
import { AuthTokens } from '../../src/features/auth/libs/tokens';
import { setupFixture } from '../app/fixture';
import { generateUserInput } from '../helpers/generate-user-input';

async function setupLocalFixture() {
  const fixture = await setupFixture();
  const state = { auth: fixture.module.get(AuthService) };
  const input = generateUserInput();
  const id = ObjectId.generate(ObjectType.Account);
  const hasher = fixture.module.get<PasswordHasher>(AuthTokens.PasswordHasher);
  const created = {
    type: EventType.MemberAccountCreated,
    aggregate: { id: id.buffer, version: 1 },
    body: {
      email: input.email.toLowerCase(),
      username: input.username.toLowerCase(),
      roles: [AccountRole.Member],
      passwordHash: await hasher.hash(input.password),
    },
    timestamp: new Date(),
  };
  const statusChanged = (status: AccountStatus, version: number) => ({
    type: EventType.MemberAccountStatusChanged,
    aggregate: { id: id.buffer, version },
    body: { status },
    timestamp: new Date(),
  });
  const login = () =>
    fixture.request.post('/auth/login').send({ identifier: input.username, password: input.password });
  return { ...fixture, state, created, statusChanged, login };
}

describe('account projection (auth)', () => {
  test.concurrent('MemberAccountCreated lets the member sign in; a replay changes nothing', async () => {
    const { state, created, login, teardown } = await setupLocalFixture();
    try {
      await MemberAccountCreatedEventHandler.handle({ state } as never, created as never);
      await MemberAccountCreatedEventHandler.handle({ state } as never, created as never);

      await login().expect(200);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a suspension blocks sign-in and revokes sessions; reactivation restores sign-in', async () => {
    const { state, created, statusChanged, login, request, teardown } = await setupLocalFixture();
    try {
      await MemberAccountCreatedEventHandler.handle({ state } as never, created as never);
      const { body: tokens } = await login().expect(200);

      await MemberAccountStatusChangedEventHandler.handle(
        { state } as never,
        statusChanged(AccountStatus.SUSPENDED, 2) as never
      );
      const blocked = await login().expect(403);
      expect(blocked.body.error.code).toBe('ACCOUNT_DISABLED');
      await request.post('/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);

      await MemberAccountStatusChangedEventHandler.handle(
        { state } as never,
        statusChanged(AccountStatus.ACTIVE, 3) as never
      );
      await login().expect(200);
    } finally {
      await teardown();
    }
  });
});
