import type { MigrationContext } from '../../src/libs/types';

export const description = 'auth: credentials and sessions tables';

/** Mirrors apps/auth/src/features/{credential,session}/repositories/postgresql/ (Drizzle schema). */
export async function up(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('AUTH_POSTGRES_URI');
  await sql.query(`
    CREATE TABLE IF NOT EXISTS credentials (
      id            text PRIMARY KEY,
      email         text NOT NULL UNIQUE,
      username      text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      status        text NOT NULL,
      roles         text[] NOT NULL DEFAULT '{}',
      created_at    timestamptz NOT NULL,
      updated_at    timestamptz NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id          text PRIMARY KEY,
      account_id  text NOT NULL,
      family_id   text NOT NULL,
      secret_hash text NOT NULL,
      expires_at  timestamptz NOT NULL,
      created_at  timestamptz NOT NULL,
      revoked_at  timestamptz,
      replaced_by text,
      user_agent  text,
      ip          text
    );

    CREATE INDEX IF NOT EXISTS sessions_account_idx ON sessions (account_id);
    CREATE INDEX IF NOT EXISTS sessions_family_idx ON sessions (family_id);
    CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);
  `);
}

export async function down(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('AUTH_POSTGRES_URI');
  await sql.query('DROP TABLE IF EXISTS sessions; DROP TABLE IF EXISTS credentials;');
}
