import { Inject, Injectable } from '@nestjs/common';
import { AggregateFactory } from '@exodus/arque/core';
import { ObjectId } from '@exodus/object-id';
import {
  AccountAlreadyExistsError,
  AccountProfile,
  AccountRole,
  AccountStatus,
} from '@exodus/common';
import {
  AccountAggregate,
  AccountCommand,
  AccountState,
} from './aggregates/account.aggregate';
import { AccountTokens } from './libs/tokens';
import type { Account, CreateMemberAccountInput } from './repositories/account.repository';

function toAccount(id: ObjectId, state: AccountState): Account {
  return { id, ...state };
}

/**
 * Account commands (CQRS write side; reads live in `AccountQueryService`).
 * Writes go through the event-sourced aggregate, the source of truth. No
 * messaging here: results say whether state changed so the entry layer
 * (controllers) dispatches integration events only for real changes.
 */
@Injectable()
export class AccountService {
  constructor(
    @Inject(AccountTokens.Aggregate)
    private readonly aggregates: AggregateFactory<AccountAggregate>
  ) {}

  /** Idempotent on `id`: retrying with the same id and identity returns `created: false`. */
  async createMemberAccount(
    input: CreateMemberAccountInput
  ): Promise<{ account: Account; created: boolean }> {
    const aggregate = await this.aggregates.load(input.id.buffer);

    if (aggregate.version > 0) {
      const existing = toAccount(input.id, aggregate.state);
      if (existing.email === input.email && existing.username === input.username) {
        return { account: existing, created: false };
      }
      throw new AccountAlreadyExistsError();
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

    return { account: toAccount(input.id, aggregate.state), created: true };
  }

  async updateProfile(id: ObjectId, profile: AccountProfile): Promise<Account> {
    const aggregate = await this.aggregates.load(id.buffer);
    await aggregate.process(
      { type: AccountCommand.UpdateProfile, args: [profile] },
      id.buffer
    );
    return toAccount(id, aggregate.state);
  }

  async changeStatus(
    id: ObjectId,
    status: AccountStatus,
    reason?: string
  ): Promise<{ account: Account; changed: boolean }> {
    const aggregate = await this.aggregates.load(id.buffer);
    if (aggregate.version > 0 && aggregate.state.status === status) {
      return { account: toAccount(id, aggregate.state), changed: false };
    }

    await aggregate.process(
      { type: AccountCommand.ChangeStatus, args: [{ status, reason }] },
      id.buffer
    );
    return { account: toAccount(id, aggregate.state), changed: true };
  }
}
