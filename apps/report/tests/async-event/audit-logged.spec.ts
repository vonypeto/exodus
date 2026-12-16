import '../setup';
import { generateAuditLoggedEvent } from '../helpers/generate-audit-event';
import { setupFixture } from './fixture';

describe('AuditLogged', () => {
  test.concurrent('stores the entry once, even when Kafka redelivers it', async () => {
    const { consumer, reports, teardown } = await setupFixture();
    try {
      const event = generateAuditLoggedEvent('account.status-changed');

      await consumer.handleAuditLoggedAsyncEvent(event);
      await consumer.handleAuditLoggedAsyncEvent(event);

      const page = await reports.auditLog({ first: 10 });
      expect(page.edges).toHaveLength(1);
      expect(page.edges[0]!.node).toMatchObject({
        id: event.id,
        action: 'account.status-changed',
        target: event.payload.target,
        actor: event.payload.actor,
      });
    } finally {
      await teardown();
    }
  });
});
