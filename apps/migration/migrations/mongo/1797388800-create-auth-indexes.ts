import type { MigrationContext } from '../../src/libs/types';

export const description = 'auth: unique credential identifiers + session indexes (TTL on expiresAt)';

/** Mirrors the indexes declared in apps/auth/src/features/{credential,session}/repositories. */
export async function up(context: MigrationContext): Promise<void> {
  const db = await context.mongo('AUTH_MONGODB_URI');
  await db.collection('credentials').createIndexes([
    { key: { email: 1 }, name: 'email_1', unique: true },
    { key: { username: 1 }, name: 'username_1', unique: true },
  ]);
  await db.collection('sessions').createIndexes([
    { key: { account: 1 }, name: 'account_1' },
    { key: { family: 1 }, name: 'family_1' },
    { key: { expiresAt: 1 }, name: 'expiresAt_1', expireAfterSeconds: 0 },
  ]);
}

export async function down(context: MigrationContext): Promise<void> {
  const db = await context.mongo('AUTH_MONGODB_URI');
  for (const name of ['email_1', 'username_1']) {
    await db.collection('credentials').dropIndex(name).catch(() => undefined);
  }
  for (const name of ['account_1', 'family_1', 'expiresAt_1']) {
    await db.collection('sessions').dropIndex(name).catch(() => undefined);
  }
}
