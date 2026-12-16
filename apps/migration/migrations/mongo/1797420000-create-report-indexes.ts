import type { MigrationContext } from '../../src/libs/types';

export const description = 'report: read-model and audit-log indexes';

export async function up(context: MigrationContext): Promise<void> {
  const db = await context.mongo('REPORT_MONGODB_URI');
  await db.collection('report_accounts').createIndexes([
    { key: { status: 1 }, name: 'status_1' },
    { key: { createdAt: 1 }, name: 'createdAt_1' },
  ]);
  await db.collection('audit_logs').createIndex({ target: 1 }, { name: 'target_1' });
}

export async function down(context: MigrationContext): Promise<void> {
  const db = await context.mongo('REPORT_MONGODB_URI');
  await db.collection('report_accounts').dropIndexes().catch(() => undefined);
  await db.collection('audit_logs').dropIndexes().catch(() => undefined);
}
