import type { MigrationContext } from '../../src/libs/types';

export const description = 'account: reservations table (unique email/username claimed before registration)';

export async function up(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('ACCOUNT_POSTGRES_URI');
  await sql.query(`
    CREATE TABLE IF NOT EXISTS reservations (
      id         text COLLATE "C" PRIMARY KEY,
      key        text COLLATE "C" NOT NULL UNIQUE,
      account_id text COLLATE "C" NOT NULL,
      created_at timestamptz NOT NULL
    );
  `);
}

export async function down(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('ACCOUNT_POSTGRES_URI');
  await sql.query('DROP TABLE IF EXISTS reservations;');
}
