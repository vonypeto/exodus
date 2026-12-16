import { Connection } from 'mongoose';
import { MongooseRepository } from '@exodus/mongodb-repository';
import { AccountRole, AccountStatus, AccountType } from '@exodus/common';
import { Account } from '../account.repository';
import type { AccountRepository } from '../account.repository';

/**
 * MongoDB implementation (`inject: [MongoTokens.Connection]`).
 * Indexes mirror `apps/migration/migrations/mongo/*-account-*.ts`.
 *
 * This is a read model rebuilt from events, so it tolerates replication lag:
 * reads go to secondaries when available (horizontal read scaling).
 */
export function AccountMongoRepositoryFactory(connection: Connection): AccountRepository {
  return new MongooseRepository<Account>({
    connection,
    name: 'Account',
    collection: 'accounts',
    readPreference: 'secondaryPreferred',
    fields: {
      email: { type: String, required: true },
      username: { type: String, required: true },
      type: { type: String, enum: Object.values(AccountType), required: true },
      roles: { type: [String], enum: Object.values(AccountRole), default: [] },
      status: { type: String, enum: Object.values(AccountStatus), required: true },
      firstName: String,
      lastName: String,
      phoneNumber: String,
      createdAt: { type: Date, required: true },
      updatedAt: { type: Date, required: true },
    },
    indexes: [
      [{ email: 1 }, { unique: true }],
      [{ username: 1 }, { unique: true }],
      // Keyset pagination: equality field first, then the cursor field.
      [{ status: 1, _id: -1 }],
    ],
  });
}
