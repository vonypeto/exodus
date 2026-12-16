import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { DrizzleRepository, PostgresDatabase } from '@exodus/postgresql-repository';
import { Reservation } from '../reservation.repository';
import type { ReservationRepository } from '../reservation.repository';

/** Keep in sync with `apps/migration/migrations/postgres/*-create-reservations-table.ts`. */
export const reservationsTable = pgTable('reservations', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  account: text('account_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

export function ReservationPostgresRepositoryFactory(db: PostgresDatabase): ReservationRepository {
  return new DrizzleRepository<Reservation>({
    db,
    table: reservationsTable,
    objectIdFields: ['account'],
  });
}
