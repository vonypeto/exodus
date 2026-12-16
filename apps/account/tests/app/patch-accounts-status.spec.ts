import '../setup';
import { AccountAsyncEventType, AccountRole, AccountStatus } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { generateCreateAccountInput } from '../helpers/generate-account';
import { AccountService } from '../../src/features/account/account.service';
import { setupFixture } from './fixture';

/** Fixture plus one created account and an admin token. */
async function setupLocalFixture() {
  const fixture = await setupFixture();
  const input = generateCreateAccountInput();
  await fixture.module.get(AccountService).createMemberAccount(input);

  const adminToken = await fixture.signAccessToken({ id: ObjectId.generate(), roles: [AccountRole.Admin] });
  return { ...fixture, accountId: input.id.toString(), adminToken };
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

  test.concurrent('setting the current status again re-sends AccountStatusChanged (heals a failed dispatch)', async () => {
    const { request, dispatch, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      await request
        .patch(`/accounts/${accountId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: AccountStatus.ACTIVE })
        .expect(200);

      expect(dispatch).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          type: AccountAsyncEventType.StatusChanged,
          payload: expect.objectContaining({ status: AccountStatus.ACTIVE }),
        }),
        expect.anything()
      );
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
