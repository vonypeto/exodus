import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { DrizzleRepository, PostgresDatabase } from '@exodus/postgresql-repository';
import { Session } from '../session.repository';
import type { SessionRepository } from '../session.repository';

/**
 * PostgreSQL schema for sessions (expired rows are purged by a scheduled job).
 * Keep in sync with `apps/migration/migrations/postgres/*-create-auth-tables.ts`.
 */
export const sessionsTable = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    account: text('account_id').notNull(),
    family: text('family_id').notNull(),
    secretHash: text('secret_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    replacedBy: text('replaced_by'),
    userAgent: text('user_agent'),
    ip: text('ip'),
  },
  (table) => [
    index('sessions_account_idx').on(table.account),
    index('sessions_family_idx').on(table.family),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ]
);

/** PostgreSQL implementation (`inject: [PostgresTokens.Database]`). */
export function SessionPostgresRepositoryFactory(db: PostgresDatabase): SessionRepository {
  return new DrizzleRepository<Session>({
    db,
    table: sessionsTable,
    objectIdFields: ['account', 'family', 'replacedBy'],
  });
}
