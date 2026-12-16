import { Entity } from '@exodus/repository';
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

export type CreateMemberAccountInput = Pick<Account, 'id' | 'email' | 'username'> & {
  roles?: AccountRole[];
};

export type ListAccountsInput = {
  page: number;
  limit: number;
  status?: AccountStatus;
};
