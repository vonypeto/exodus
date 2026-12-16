import type { MigrationContext } from '../../src/libs/types';

export const description = 'account: reservations (unique email/username claimed before registration)';

export async function up(context: MigrationContext): Promise<void> {
  const db = await context.mongo('ACCOUNT_MONGODB_URI');
  await db.collection('reservations').createIndex({ key: 1 }, { name: 'key_1', unique: true });
}

export async function down(context: MigrationContext): Promise<void> {
  const db = await context.mongo('ACCOUNT_MONGODB_URI');
  await db.collection('reservations').drop().catch(() => undefined);
}
