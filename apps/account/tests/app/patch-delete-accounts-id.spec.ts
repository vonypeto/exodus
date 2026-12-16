import '../setup';
import { AccountRole, AccountStatus, AsyncEventContexts, AuditAsyncEventType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountService } from '../../src/features/account/account.service';
import { generateRegisterMemberInput } from '../helpers/generate-account';
import { setupFixture } from './fixture';

async function setupLocalFixture() {
  const fixture = await setupFixture();
  const account = await fixture.module.get(AccountService).registerMember(generateRegisterMemberInput());
  const adminId = ObjectId.generate();
  const adminToken = await fixture.signAccessToken({ id: adminId, roles: [AccountRole.Admin] });
  return { ...fixture, accountId: account.id.toString(), adminId, adminToken };
}

function auditCalls(dispatch: jest.Mock) {
  return dispatch.mock.calls
    .filter(([contexts, event]) => contexts.includes(AsyncEventContexts.Report) && event.type === AuditAsyncEventType.Logged)
    .map(([, event]) => event.payload);
}

describe('PATCH /accounts/:id and DELETE /accounts/:id (backoffice)', () => {
  test.concurrent('an admin updates a profile and the change is audited', async () => {
    const { request, dispatch, accountId, adminId, adminToken, teardown } = await setupLocalFixture();
    try {
      const response = await request
        .patch(`/accounts/${accountId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ firstName: 'Ada', lastName: 'Lovelace' })
        .expect(200);

      expect(response.body).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace' });
      expect(auditCalls(dispatch)).toEqual([
        { actor: adminId, action: 'account.updated', target: ObjectId.from(accountId), changes: { firstName: 'Ada', lastName: 'Lovelace' } },
      ]);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a partial update keeps the fields that were not sent', async () => {
    const { request, dispatch, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      await request.patch(`/accounts/${accountId}`).set('Authorization', `Bearer ${adminToken}`).send({ firstName: 'Ada', lastName: 'Lovelace' }).expect(200);
      const response = await request.patch(`/accounts/${accountId}`).set('Authorization', `Bearer ${adminToken}`).send({ phoneNumber: '+639171234567' }).expect(200);

      expect(response.body).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace', phoneNumber: '+639171234567' });
      expect(auditCalls(dispatch).at(-1)?.changes).toEqual({ phoneNumber: '+639171234567' });
    } finally {
      await teardown();
    }
  });

  test.concurrent('roles cannot be changed through the profile update', async () => {
    const { request, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      await request.patch(`/accounts/${accountId}`).set('Authorization', `Bearer ${adminToken}`).send({ roles: [AccountRole.Admin] }).expect(400);
    } finally {
      await teardown();
    }
  });

  test.concurrent('deleting twice returns the account but audits only the real change', async () => {
    const { request, dispatch, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      await request.delete(`/accounts/${accountId}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
      const again = await request.delete(`/accounts/${accountId}`).set('Authorization', `Bearer ${adminToken}`).expect(200);

      expect(again.body.status).toBe(AccountStatus.DELETED);
      expect(auditCalls(dispatch).map((call) => call.action)).toEqual(['account.deleted']);
    } finally {
      await teardown();
    }
  });

  test.concurrent('an admin deletes an account (status DELETED) and the deletion is audited', async () => {
    const { request, dispatch, accountId, adminId, adminToken, teardown } = await setupLocalFixture();
    try {
      const response = await request.delete(`/accounts/${accountId}`).set('Authorization', `Bearer ${adminToken}`).expect(200);

      expect(response.body.status).toBe(AccountStatus.DELETED);
      expect(auditCalls(dispatch)).toEqual([{ actor: adminId, action: 'account.deleted', target: ObjectId.from(accountId), changes: {} }]);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a failed audit dispatch does not fail the change', async () => {
    const { request, dispatch, accountId, adminToken, teardown } = await setupLocalFixture();
    try {
      dispatch.mockRejectedValueOnce(new Error('kafka down'));

      await request.delete(`/accounts/${accountId}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a member is forbidden', async () => {
    const { request, signAccessToken, accountId, teardown } = await setupLocalFixture();
    try {
      const memberToken = await signAccessToken({ id: ObjectId.generate() });
      await request.patch(`/accounts/${accountId}`).set('Authorization', `Bearer ${memberToken}`).send({ firstName: 'X' }).expect(403);
      await request.delete(`/accounts/${accountId}`).set('Authorization', `Bearer ${memberToken}`).expect(403);
    } finally {
      await teardown();
    }
  });
});
