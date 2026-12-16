import { Connection } from 'mongoose';
import { MongooseRepository } from '@exodus/mongodb-repository';
import { Session } from '../session.repository';
import type { SessionRepository } from '../session.repository';

/**
 * MongoDB implementation (`inject: [MongoTokens.Connection]`).
 * Indexes mirror `apps/migration/migrations/mongo/*-create-auth-indexes.ts`.
 */
export function SessionMongoRepositoryFactory(connection: Connection): SessionRepository {
  return new MongooseRepository<Session>({
    connection,
    name: 'Session',
    collection: 'sessions',
    objectIdFields: ['account', 'family', 'replacedBy'],
    fields: {
      account: { type: Buffer, required: true },
      family: { type: Buffer, required: true },
      secretHash: { type: String, required: true },
      expiresAt: { type: Date, required: true },
      createdAt: { type: Date, required: true },
      revokedAt: Date,
      replacedBy: Buffer,
      userAgent: String,
      ip: String,
    },
    indexes: [
      [{ account: 1 }],
      [{ family: 1 }],
      // MongoDB deletes expired sessions automatically.
      [{ expiresAt: 1 }, { expireAfterSeconds: 0 }],
    ],
  });
}
