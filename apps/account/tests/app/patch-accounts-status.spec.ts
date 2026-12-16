import '../setup';
import { INTERNAL_API_KEY_HEADER } from '@exodus/auth-guard';
import { AccountAsyncEventType, AccountRole, AccountStatus } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { generateCreateAccountInput } from '../helpers/generate-account';
import { TEST_INTERNAL_API_KEY, setupFixture } from './fixture';

/** Fixture plus one created account and an admin token. */
async function setupLocalFixture() {
  const fixture = await setupFixture();
  const input = generateCreateAccountInput();
  await fixture.request
    .post('/internal/accounts')
    .set(INTERNAL_API_KEY_HEADER, TEST_INTERNAL_API_KEY)
    .send(input)
    .expect(201);
  fixture.dispatch.mockClear();

  const adminToken = await fixture.signAccessToken({ id: ObjectId.generate(), roles: [AccountRole.Admin] });
  return { ...fixture, accountId: input.id, adminToken };
}

describe('PATCH /accounts/:id/status', () => {
  test.concurrent('an admin suspends an account and AccountStatusChanged is dispatched', async () => {
    const { request, dispatch, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      const response = await request
        .patch(`/accounts/${accountId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: AccountStatus.SUSPENDED, reason: 'chargeback' })
        .expect(200);

      expect(response.body.status).toBe(AccountStatus.SUSPENDED);
      expect(dispatch).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          type: AccountAsyncEventType.StatusChanged,
          payload: expect.objectContaining({ status: AccountStatus.SUSPENDED }),
        }),
        expect.anything()
      );
    } finally {
      await teardown();
    }
  });

  test.concurrent('setting the current status again dispatches nothing', async () => {
    const { request, dispatch, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      await request
        .patch(`/accounts/${accountId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: AccountStatus.ACTIVE })
        .expect(200);

      expect(dispatch).not.toHaveBeenCalled();
    } finally {
      await teardown();
    }
  });

  test.concurrent('a member is forbidden', async () => {
    const { request, signAccessToken, accountId, teardown } = await setupLocalFixture();
    try {
      const memberToken = await signAccessToken({ id: ObjectId.generate() });

      await request
        .patch(`/accounts/${accountId}/status`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ status: AccountStatus.SUSPENDED })
        .expect(403);
    } finally {
      await teardown();
    }
  });
});
