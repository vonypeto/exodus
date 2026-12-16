import { Entity, Repository } from '@exodus/repository';
import { ObjectId } from '@exodus/object-id';

/** A unique value claimed by one account, e.g. `email:ada@example.com` (unique `key`). */
export type Reservation = Entity & {
  key: string;
  account: ObjectId;
  createdAt: Date;
};

/**
 * Implementations:
 * - `mongodb/reservation.mongodb.repository.ts` (active)
 * - `postgresql/reservation.postgresql.repository.ts`
 */
export type ReservationRepository = Repository<Reservation>;
