import type { MigrationContext } from '../../src/libs/types';

export const description = 'text columns use COLLATE "C"; (status, id) keyset index on accounts';

/**
 * The repositories compare and sort text byte-wise (`COLLATE "C"`) so results
 * match MongoDB whatever the database locale is, and ObjectIds (base58 text)
 * sort by time. Declaring the columns `COLLATE "C"` lets those expressions use
 * the column indexes: `ORDER BY id`, `id < cursor`, `email LIKE 'ada%'`.
 * Equality and uniqueness do not change (both collations are deterministic).
 *
 * On a large table `ALTER COLUMN TYPE` rewrites the column and its indexes under
 * an exclusive lock: run it in a maintenance window, or create the new indexes
 * `CONCURRENTLY` first.
 */
const TEXT_COLUMNS: Array<[uriKey: string, table: string, columns: string[]]> = [
  ['AUTH_POSTGRES_URI', 'credentials', ['id', 'email', 'username', 'password_hash', 'status']],
  [
    'AUTH_POSTGRES_URI',
    'sessions',
    ['id', 'account_id', 'family_id', 'secret_hash', 'replaced_by', 'user_agent', 'ip'],
  ],
  [
    'ACCOUNT_POSTGRES_URI',
    'accounts',
    ['id', 'email', 'username', 'type', 'status', 'first_name', 'last_name', 'phone_number'],
  ],
];

async function setCollation(context: MigrationContext, collation: '"C"' | '"default"') {
  for (const [uriKey, table, columns] of TEXT_COLUMNS) {
    const sql = await context.postgres(uriKey);
    const alters = columns.map((column) => `ALTER COLUMN ${column} TYPE text COLLATE ${collation}`);
    await sql.query(`ALTER TABLE ${table} ${alters.join(', ')};`);
  }
}

export async function up(context: MigrationContext): Promise<void> {
  await setCollation(context, '"C"');
  const accounts = await context.postgres('ACCOUNT_POSTGRES_URI');
  await accounts.query(`
    CREATE INDEX IF NOT EXISTS accounts_status_id_idx ON accounts (status, id);
    DROP INDEX IF EXISTS accounts_status_created_at_idx;
  `);
}

export async function down(context: MigrationContext): Promise<void> {
  const accounts = await context.postgres('ACCOUNT_POSTGRES_URI');
  await accounts.query(`
    CREATE INDEX IF NOT EXISTS accounts_status_created_at_idx ON accounts (status, created_at);
    DROP INDEX IF EXISTS accounts_status_id_idx;
  `);
  await setCollation(context, '"default"');
}
