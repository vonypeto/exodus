import type { MigrationContext } from '../../src/libs/types';

export const description = 'account: read-model indexes';

/** Mirrors the indexes declared in apps/account/src/features/account/repositories/mongodb. */
export async function up(context: MigrationContext): Promise<void> {
  const db = await context.mongo('ACCOUNT_MONGODB_URI');
  await db.collection('accounts').createIndexes([
    { key: { email: 1 }, name: 'email_1', unique: true },
    { key: { username: 1 }, name: 'username_1', unique: true },
    { key: { status: 1, createdAt: -1 }, name: 'status_1_createdAt_-1' },
  ]);
}

export async function down(context: MigrationContext): Promise<void> {
  const db = await context.mongo('ACCOUNT_MONGODB_URI');
  for (const name of ['email_1', 'username_1', 'status_1_createdAt_-1']) {
    await db.collection('accounts').dropIndex(name).catch(() => undefined);
  }
}
