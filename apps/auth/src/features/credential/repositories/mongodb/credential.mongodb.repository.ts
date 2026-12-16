import { Connection } from 'mongoose';
import { MongooseRepository } from '@exodus/mongodb-repository';
import { AccountRole } from '@exodus/common';
import { Credential, CredentialStatus } from '../credential.repository';
import type { CredentialRepository } from '../credential.repository';

/**
 * MongoDB implementation (`inject: [MongoTokens.Connection]`).
 * Indexes mirror `apps/migration/migrations/mongo/*-create-auth-indexes.ts`.
 */
export function CredentialMongoRepositoryFactory(connection: Connection): CredentialRepository {
  return new MongooseRepository<Credential>({
    connection,
    name: 'Credential',
    collection: 'credentials',
    fields: {
      email: { type: String, required: true },
      username: { type: String, required: true },
      passwordHash: { type: String, required: true },
      status: { type: String, enum: Object.values(CredentialStatus), required: true },
      roles: { type: [String], enum: Object.values(AccountRole), default: [] },
      createdAt: { type: Date, required: true },
      updatedAt: { type: Date, required: true },
    },
    indexes: [
      [{ email: 1 }, { unique: true }],
      [{ username: 1 }, { unique: true }],
    ],
  });
}
