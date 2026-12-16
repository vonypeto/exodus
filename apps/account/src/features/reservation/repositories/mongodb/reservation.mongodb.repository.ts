import { Connection } from 'mongoose';
import { MongooseRepository } from '@exodus/mongodb-repository';
import { Reservation } from '../reservation.repository';
import type { ReservationRepository } from '../reservation.repository';

/** Indexes mirror `apps/migration/migrations/mongo/*-create-reservations.ts`. */
export function ReservationMongoRepositoryFactory(connection: Connection): ReservationRepository {
  return new MongooseRepository<Reservation>({
    connection,
    name: 'Reservation',
    collection: 'reservations',
    objectIdFields: ['account'],
    fields: {
      key: { type: String, required: true },
      account: { type: Buffer, required: true },
      createdAt: { type: Date, required: true },
    },
    indexes: [[{ key: 1 }, { unique: true }]],
  });
}
