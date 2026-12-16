import type { MigrationContext } from '../../src/libs/types';

export const description = 'account: read-model table';

/** Mirrors apps/account/src/features/account/repositories/postgresql/ (Drizzle schema). */
export async function up(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('ACCOUNT_POSTGRES_URI');
  await sql.query(`
    CREATE TABLE IF NOT EXISTS accounts (
      id           text PRIMARY KEY,
      email        text NOT NULL UNIQUE,
      username     text NOT NULL UNIQUE,
      type         text NOT NULL,
      roles        text[] NOT NULL DEFAULT '{}',
      status       text NOT NULL,
      first_name   text,
      last_name    text,
      phone_number text,
      created_at   timestamptz NOT NULL,
      updated_at   timestamptz NOT NULL
    );

    CREATE INDEX IF NOT EXISTS accounts_status_created_at_idx ON accounts (status, created_at);
  `);
}

export async function down(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('ACCOUNT_POSTGRES_URI');
  await sql.query('DROP TABLE IF EXISTS accounts;');
}
