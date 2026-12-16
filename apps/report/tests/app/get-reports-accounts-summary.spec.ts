import '../setup';
import { AccountStatus } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import { setupFixture } from './fixture';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('GET /reports/accounts/summary', () => {
  test.concurrent('aggregates accounts by status and registrations per day', async () => {
    const { request, reports, adminToken, teardown } = await setupFixture();
    try {
      const today = new Date();
      const yesterday = new Date(today.getTime() - DAY_MS);
      const old = new Date(today.getTime() - 40 * DAY_MS);
      const suspended = ObjectId.generate(ObjectType.Account);
      await reports.recordAccount(ObjectId.generate(ObjectType.Account), today);
      await reports.recordAccount(ObjectId.generate(ObjectType.Account), yesterday);
      await reports.recordAccount(suspended, yesterday);
      await reports.recordAccount(ObjectId.generate(ObjectType.Account), old);
      await reports.recordStatus(suspended, AccountStatus.SUSPENDED, today);

      const response = await request
        .get('/reports/accounts/summary?days=7')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(4);
      expect(response.body.byStatus).toEqual({ ACTIVE: 3, SUSPENDED: 1 });
      expect(response.body.registrationsByDay).toEqual([
        { day: yesterday.toISOString().slice(0, 10), count: 2 },
        { day: today.toISOString().slice(0, 10), count: 1 },
      ]);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a replayed MemberAccountCreated is counted once', async () => {
    const { request, reports, adminToken, teardown } = await setupFixture();
    try {
      const id = ObjectId.generate(ObjectType.Account);
      await reports.recordAccount(id, new Date());
      await reports.recordAccount(id, new Date());

      const response = await request.get('/reports/accounts/summary').set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(response.body.total).toBe(1);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a member is forbidden and a bad period is rejected', async () => {
    const { request, adminToken, memberToken, teardown } = await setupFixture();
    try {
      await request.get('/reports/accounts/summary').set('Authorization', `Bearer ${memberToken}`).expect(403);
      await request.get('/reports/accounts/summary?days=0').set('Authorization', `Bearer ${adminToken}`).expect(400);
      await request.get('/reports/accounts/summary').expect(401);
    } finally {
      await teardown();
    }
  });
});
