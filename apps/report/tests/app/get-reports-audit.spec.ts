import '../setup';
import { generateAuditLoggedEvent } from '../helpers/generate-audit-event';
import { setupFixture } from './fixture';

describe('GET /reports/audit', () => {
  test.concurrent('lists the audit log newest first, one page at a time', async () => {
    const { request, reports, adminToken, teardown } = await setupFixture();
    try {
      // Ids sort by creation time to the millisecond, so space the events out.
      const events = [];
      for (const action of ['account.created', 'account.updated', 'account.deleted'] as const) {
        events.push(generateAuditLoggedEvent(action));
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      for (const event of events) await reports.recordAudit(event);

      const first = await request.get('/reports/audit?first=2').set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(first.body.edges.map((edge: { node: { action: string } }) => edge.node.action)).toEqual(['account.deleted', 'account.updated']);
      expect(first.body.edges[0].node).toMatchObject({
        target: events[2]!.payload.target.toString(),
        actor: events[2]!.payload.actor.toString(),
        changes: { firstName: 'Ada' },
      });
      expect(first.body.pageInfo.hasNextPage).toBe(true);

      const second = await request
        .get(`/reports/audit?first=2&after=${first.body.pageInfo.endCursor}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(second.body.edges.map((edge: { node: { action: string } }) => edge.node.action)).toEqual(['account.created']);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a member is forbidden', async () => {
    const { request, memberToken, teardown } = await setupFixture();
    try {
      await request.get('/reports/audit').set('Authorization', `Bearer ${memberToken}`).expect(403);
    } finally {
      await teardown();
    }
  });
});
