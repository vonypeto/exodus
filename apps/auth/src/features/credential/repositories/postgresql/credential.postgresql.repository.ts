import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { DrizzleRepository, PostgresDatabase } from '@exodus/postgresql-repository';
import { Credential } from '../credential.repository';
import type { CredentialRepository } from '../credential.repository';

/**
 * PostgreSQL schema for credentials.
 * Keep in sync with `apps/migration/migrations/postgres/*-create-auth-tables.ts`.
 */
export const credentialsTable = pgTable('credentials', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  status: text('status').notNull(),
  roles: text('roles').array().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});

/** PostgreSQL implementation (`inject: [PostgresTokens.Database]`). */
export function CredentialPostgresRepositoryFactory(db: PostgresDatabase): CredentialRepository {
  return new DrizzleRepository<Credential>({ db, table: credentialsTable });
}
