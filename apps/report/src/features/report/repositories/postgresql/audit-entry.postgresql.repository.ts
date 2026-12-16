import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { DrizzleRepository, PostgresDatabase } from '@exodus/postgresql-repository';
import { AuditEntry } from '../audit-entry.repository';
import type { AuditRepository } from '../audit-entry.repository';

/** Keep in sync with `apps/migration/migrations/postgres/*-create-report-tables.ts`. */
export const auditLogsTable = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    actor: text('actor_id'),
    action: text('action').notNull(),
    target: text('target_id').notNull(),
    changes: jsonb('changes').notNull().default({}),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (table) => [index('audit_logs_target_id_idx').on(table.target)]
);

export function AuditPostgresRepositoryFactory(db: PostgresDatabase): AuditRepository {
  return new DrizzleRepository<AuditEntry>({ db, table: auditLogsTable, objectIdFields: ['actor', 'target'] });
}
