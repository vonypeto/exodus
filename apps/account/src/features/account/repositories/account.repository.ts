import { Entity, Repository } from '@exodus/repository';
import {
  AccountProfile,
  AccountRole,
  AccountStatus,
  AccountType,
} from '@exodus/common';

/** Account read model (projected from the Account aggregate's events). */
export type Account = Entity &
  AccountProfile & {
    email: string;
    username: string;
    type: AccountType;
    roles: AccountRole[];
    status: AccountStatus;
    createdAt: Date;
    updatedAt: Date;
  };

export type RegisterMemberInput = Pick<Account, 'email' | 'username'> & {
  password: string;
  roles?: AccountRole[];
};

/** Cursor-paginated, filterable account listing (newest first). */
export type ListAccountsInput = {
  first?: number;
  after?: string;
  status?: AccountStatus;
  /** Case-insensitive substring of the email address. */
  email?: string;
};

/**
 * Persistence contract for the account read model. Implementations:
 * - `mongodb/account.mongodb.repository.ts` (active)
 * - `postgresql/account.postgresql.repository.ts`
 */
export type AccountRepository = Repository<Account>;
