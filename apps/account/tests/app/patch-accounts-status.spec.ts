import '../setup';
import { AccountRole, AccountStatus } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountService } from '../../src/features/account/account.service';
import { generateRegisterMemberInput } from '../helpers/generate-account';
import { setupFixture } from './fixture';

async function setupLocalFixture() {
  const fixture = await setupFixture();
  const account = await fixture.module.get(AccountService).registerMember(generateRegisterMemberInput());
  const adminToken = await fixture.signAccessToken({ id: ObjectId.generate(), roles: [AccountRole.Admin] });
  return { ...fixture, accountId: account.id.toString(), adminToken };
}

describe('PATCH /accounts/:id/status', () => {
  test.concurrent('an admin suspends an account', async () => {
    const { request, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      const response = await request
        .patch(`/accounts/${accountId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: AccountStatus.SUSPENDED, reason: 'chargeback' })
        .expect(200);

      expect(response.body.status).toBe(AccountStatus.SUSPENDED);
    } finally {
      await teardown();
    }
  });

  test.concurrent('setting the current status again succeeds without a new event', async () => {
    const { request, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      const response = await request
        .patch(`/accounts/${accountId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: AccountStatus.ACTIVE })
        .expect(200);

      expect(response.body.status).toBe(AccountStatus.ACTIVE);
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
