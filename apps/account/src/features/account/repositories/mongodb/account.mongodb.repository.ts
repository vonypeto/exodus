import { Connection } from 'mongoose';
import { MongooseRepository } from '@exodus/mongodb-repository';
import { AccountRole, AccountStatus, AccountType } from '@exodus/common';
import { Account } from '../../account.types';
import type { AccountRepository } from '../account.repository';

/**
 * MongoDB implementation (`inject: [getConnectionToken()]`).
 * Indexes mirror `apps/migration/migrations/mongo/*-create-account-indexes.ts`.
 */
export function AccountMongoRepositoryFactory(connection: Connection): AccountRepository {
  return new MongooseRepository<Account>({
    connection,
    name: 'Account',
    collection: 'accounts',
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
      [{ status: 1, createdAt: -1 }],
    ],
  });
}
