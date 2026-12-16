import type { MigrationContext } from '../../src/libs/types';

export const description = 'report: read-model and audit-log tables';

export async function up(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('REPORT_POSTGRES_URI');
  await sql.query(`
    CREATE TABLE IF NOT EXISTS report_accounts (
      id         text COLLATE "C" PRIMARY KEY,
      status     text COLLATE "C" NOT NULL,
      created_at timestamptz NOT NULL,
      updated_at timestamptz NOT NULL
    );
    CREATE INDEX IF NOT EXISTS report_accounts_created_at_idx ON report_accounts (created_at);
    CREATE INDEX IF NOT EXISTS report_accounts_status_idx ON report_accounts (status);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id        text COLLATE "C" PRIMARY KEY,
      actor_id  text COLLATE "C",
      action    text COLLATE "C" NOT NULL,
      target_id text COLLATE "C" NOT NULL,
      changes   jsonb NOT NULL DEFAULT '{}',
      at        timestamptz NOT NULL
    );
    CREATE INDEX IF NOT EXISTS audit_logs_target_id_idx ON audit_logs (target_id);
  `);
}

export async function down(context: MigrationContext): Promise<void> {
  const sql = await context.postgres('REPORT_POSTGRES_URI');
  await sql.query('DROP TABLE IF EXISTS audit_logs; DROP TABLE IF EXISTS report_accounts;');
}
