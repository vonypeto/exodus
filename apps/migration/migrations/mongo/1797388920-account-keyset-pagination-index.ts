import type { MigrationContext } from '../../src/libs/types';

export const description = 'account: (status, _id) index for keyset pagination';

const KEYSET_INDEX = 'status_1__id_-1';
const OLD_INDEX = 'status_1_createdAt_-1';

/**
 * `GET /accounts?status=…&after=…` filters by status and pages by `_id`
 * (`_id < cursor ORDER BY _id DESC LIMIT n`). With `{ status: 1, _id: -1 }`
 * each page is an index range scan, constant time at any depth.
 * The old `(status, createdAt)` index no longer matches a query and is dropped.
 */
export async function up(context: MigrationContext): Promise<void> {
  const accounts = (await context.mongo('ACCOUNT_MONGODB_URI')).collection('accounts');
  await accounts.createIndex({ status: 1, _id: -1 }, { name: KEYSET_INDEX });
  await accounts.dropIndex(OLD_INDEX).catch(() => undefined);
}

export async function down(context: MigrationContext): Promise<void> {
  const accounts = (await context.mongo('ACCOUNT_MONGODB_URI')).collection('accounts');
  await accounts.createIndex({ status: 1, createdAt: -1 }, { name: OLD_INDEX });
  await accounts.dropIndex(KEYSET_INDEX).catch(() => undefined);
}
