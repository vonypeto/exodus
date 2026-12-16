import { Inject, Injectable } from '@nestjs/common';
import { AggregateFactory } from '@exodus/arque/core';
import { ObjectId } from '@exodus/object-id';
import type { Connection, Filter } from '@exodus/repository';
import type { AccountAggregate } from './aggregates/account.aggregate';
import { AccountTokens } from './libs/tokens';
import type {
  Account,
  AccountRepository,
  ListAccountsInput,
} from './repositories/account.repository';

/**
 * Account reads (CQRS query side). Reads come from the projected read model, which is eventually
 * consistent: the projection lags the event store, and reads may go to a
 * MongoDB secondary. `findById` falls back to the event-sourced aggregate only
 * when the row does not exist yet; it does not hide a stale row. Commands return
 * the new state, so callers that need read-your-writes use that result.
 */
@Injectable()
export class AccountQueryService {
  constructor(
    @Inject(AccountTokens.Repository)
    private readonly accounts: AccountRepository,
    @Inject(AccountTokens.Aggregate)
    private readonly aggregates: AggregateFactory<AccountAggregate>
  ) {}

  async findById(id: ObjectId): Promise<Account | null> {
    const projected = await this.accounts.findById(id);
    if (projected) return projected;

    const aggregate = await this.aggregates.load(id.buffer);
    return aggregate.version > 0 ? { id, ...aggregate.state } : null;
  }

  /** Keyset pagination: no `count()` per request and no rows skipped or repeated under inserts. */
  async list(input: ListAccountsInput = {}): Promise<Connection<Account>> {
    const filter: Filter<Account> = {
      status: input.status,
      email: input.email ? { contains: input.email } : undefined,
    };
    return this.accounts.connection(filter, { first: input.first, after: input.after, order: 'desc' });
  }
}
