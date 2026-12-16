import { Inject, Injectable, Optional } from '@nestjs/common';
import { AggregateFactory } from '@exodus/arque/core';
import { ObjectId } from '@exodus/object-id';
import { AccountProfile, AccountRole, AccountStatus } from '@exodus/common';
import {
  AccountAggregate,
  AccountCommand,
  AccountState,
} from './aggregates/account.aggregate';
import type { AccountEventsPublisher } from './account-events.publisher';
import type { Account, CreateMemberAccountInput, ListAccountsInput } from './account.types';
import { AccountAlreadyExistsError } from './libs/errors';
import { AccountTokens } from './libs/tokens';
import type { AccountRepository } from './repositories/account.repository';

function toAccount(id: ObjectId, state: AccountState): Account {
  return { id, ...state };
}

/**
 * Account use cases. Writes go through the event-sourced aggregate (source of
 * truth); reads use the projected read model, falling back to the aggregate
 * while the projection catches up.
 */
@Injectable()
export class AccountService {
  constructor(
    @Inject(AccountTokens.Aggregate)
    private readonly aggregates: AggregateFactory<AccountAggregate>,
    @Inject(AccountTokens.Repository)
    private readonly accounts: AccountRepository,
    @Optional()
    @Inject(AccountTokens.EventsPublisher)
    private readonly publisher?: AccountEventsPublisher
  ) {}

  /** Idempotent on `id`: retrying with the same id and identity returns the same account. */
  async createMemberAccount(input: CreateMemberAccountInput): Promise<Account> {
    const aggregate = await this.aggregates.load(input.id.buffer);

    if (aggregate.version > 0) {
      const existing = toAccount(input.id, aggregate.state);
      if (existing.email === input.email && existing.username === input.username) {
        return existing;
      }
      throw new AccountAlreadyExistsError('account id already used');
    }

    await aggregate.process(
      {
        type: AccountCommand.CreateMemberAccount,
        args: [
          {
            email: input.email,
            username: input.username,
            roles: input.roles ?? [AccountRole.Member],
          },
        ],
      },
      input.id.buffer
    );

    const account = toAccount(input.id, aggregate.state);
    await this.publisher?.accountCreated(account);
    return account;
  }

  async updateProfile(id: ObjectId, profile: AccountProfile): Promise<Account> {
    const aggregate = await this.aggregates.load(id.buffer);
    await aggregate.process(
      { type: AccountCommand.UpdateProfile, args: [profile] },
      id.buffer
    );
    return toAccount(id, aggregate.state);
  }

  async changeStatus(id: ObjectId, status: AccountStatus, reason?: string): Promise<Account> {
    const aggregate = await this.aggregates.load(id.buffer);
    if (aggregate.version > 0 && aggregate.state.status === status) {
      return toAccount(id, aggregate.state);
    }

    await aggregate.process(
      { type: AccountCommand.ChangeStatus, args: [{ status, reason }] },
      id.buffer
    );
    await this.publisher?.accountStatusChanged(id, status, reason);
    return toAccount(id, aggregate.state);
  }

  async findById(id: ObjectId): Promise<Account | null> {
    const projected = await this.accounts.findById(id);
    if (projected) return projected;

    const aggregate = await this.aggregates.load(id.buffer);
    return aggregate.version > 0 ? toAccount(id, aggregate.state) : null;
  }

  async list(input: ListAccountsInput): Promise<{ items: Account[]; total: number }> {
    const filter = input.status ? { status: input.status } : {};
    const [items, total] = await Promise.all([
      this.accounts.findMany(filter, {
        skip: (input.page - 1) * input.limit,
        limit: input.limit,
        sort: { createdAt: 'desc' },
      }),
      this.accounts.count(filter),
    ]);
    return { items, total };
  }
}
