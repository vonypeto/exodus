import { Inject, Injectable, Logger } from '@nestjs/common';
import { AggregateFactory } from '@exodus/arque/core';
import { ObjectId } from '@exodus/object-id';
import { DuplicateKeyError } from '@exodus/repository';
import type { Connection, Filter } from '@exodus/repository';
import { ObjectType } from '@exodus/shared';
import type { PasswordHasher } from '@exodus/password-hasher';
import {
  AccountProfile,
  AccountRole,
  AccountStatus,
  IdentityTakenError,
} from '@exodus/common';
import { AccountAggregate, AccountCommand } from './aggregates/account.aggregate';
import { AccountTokens } from './libs/tokens';
import type {
  Account,
  AccountRepository,
  ListAccountsInput,
  RegisterMemberInput,
} from './repositories/account.repository';
import type {
  Reservation,
  ReservationRepository,
} from '../reservation/repositories/reservation.repository';

/**
 * Account commands and reads. Reads use the projected read model (eventually
 * consistent, may come from a MongoDB secondary); commands return the new state,
 * so callers that need read-your-writes use that result.
 * Writes go through the event-sourced aggregate, the source of truth. Other
 * services learn about changes from its events (auth's account projection), not
 * from calls or async events.
 */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @Inject(AccountTokens.Aggregate)
    private readonly aggregates: AggregateFactory<AccountAggregate>,
    @Inject(AccountTokens.Repository)
    private readonly accounts: AccountRepository,
    @Inject(AccountTokens.ReservationRepository)
    private readonly reservations: ReservationRepository,
    @Inject(AccountTokens.PasswordHasher)
    private readonly hasher: PasswordHasher
  ) {}

  /** The only way a member is created (self-registration and admins alike). */
  async registerMember(input: RegisterMemberInput): Promise<Account> {
    const email = input.email.trim().toLowerCase();
    const username = input.username.trim().toLowerCase();
    const id = ObjectId.generate(ObjectType.Account);

    const reservations = await this.reserve(id, [`email:${email}`, `username:${username}`]);
    try {
      const aggregate = await this.aggregates.load(id.buffer);
      await aggregate.process(
        {
          type: AccountCommand.CreateMemberAccount,
          args: [
            {
              email,
              username,
              roles: input.roles ?? [AccountRole.Member],
              passwordHash: await this.hasher.hash(input.password),
            },
          ],
        },
        id.buffer
      );
      return { id, ...aggregate.state };
    } catch (error) {
      await this.releaseUnlessSaved(id, reservations);
      throw error;
    }
  }

  /** Only the fields present are changed (`undefined` means "not sent"). */
  async updateProfile(id: ObjectId, profile: AccountProfile): Promise<Account> {
    const changes = Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== undefined));
    const aggregate = await this.aggregates.load(id.buffer);
    await aggregate.process(
      { type: AccountCommand.UpdateProfile, args: [changes] },
      id.buffer
    );
    return { id, ...aggregate.state };
  }

  /**
   * One read-model query for all ids (used by `DataloaderService`). An id not
   * projected yet is loaded from its aggregate (a missing row only, not a stale one).
   */
  async findByIds(ids: readonly ObjectId[]): Promise<Account[]> {
    const projected = await this.accounts.findMany({ id: { in: [...ids] } });
    const found = new Set(projected.map((account) => account.id.toString()));
    const missing = ids.filter((id) => !found.has(id.toString()));

    const fromAggregates = await Promise.all(
      missing.map(async (id) => {
        const aggregate = await this.aggregates.load(id.buffer);
        return aggregate.version > 0 ? { id, ...aggregate.state } : null;
      })
    );
    return [...projected, ...fromAggregates.filter((account) => account !== null)];
  }

  /** Keyset pagination: no `count()` per request and no rows skipped or repeated under inserts. */
  async list(input: ListAccountsInput = {}): Promise<Connection<Account>> {
    const filter: Filter<Account> = {
      status: input.status,
      email: input.email ? { contains: input.email } : undefined,
    };
    return this.accounts.connection(filter, { first: input.first, after: input.after, order: 'desc' });
  }

  /**
   * Claims unique values before the command (Opexa's reservation pattern): the
   * read model is updated later by the projection, so it cannot enforce uniqueness.
   */
  private async reserve(account: ObjectId, keys: string[]): Promise<Reservation[]> {
    const createdAt = new Date();
    const reservations = keys.map((key) => ({
      id: ObjectId.generate(ObjectType.Reservation),
      key,
      account,
      createdAt,
    }));
    try {
      await this.reservations.createMany(reservations);
      return reservations;
    } catch (error) {
      // A partial insert must not keep the other value claimed.
      await this.release(reservations);
      if (error instanceof DuplicateKeyError) throw new IdentityTakenError();
      throw error;
    }
  }

  /**
   * After a failed command. The event may be saved even though publishing it failed: keep the claims
   * of an account that exists. When the store cannot tell, keep them too (releasing could let a second
   * account take the email of a saved one) and log the account id for cleanup. Never throws.
   */
  private async releaseUnlessSaved(account: ObjectId, reservations: Reservation[]) {
    let saved: boolean;
    try {
      saved = (await this.aggregates.load(account.buffer)).version > 0;
    } catch (error) {
      this.logger.error(
        `reservations kept, account state unknown: account=${account.toString()} error=${(error as Error).message}`
      );
      return;
    }
    if (!saved) await this.release(reservations);
  }

  /** Never hides the caller's error; a leftover claim is logged for cleanup. */
  private async release(reservations: Reservation[]) {
    const results = await Promise.allSettled(reservations.map(({ id }) => this.reservations.deleteById(id)));
    const left = reservations.filter((_, index) => results[index].status === 'rejected');
    if (left.length > 0) {
      this.logger.error(`reservations not released: keys=${left.map(({ key }) => key).join(',')}`);
    }
  }

  /** Setting the current status again changes nothing (no event, `changed: false`). */
  async changeStatus(
    id: ObjectId,
    status: AccountStatus,
    reason?: string
  ): Promise<{ account: Account; changed: boolean }> {
    const aggregate = await this.aggregates.load(id.buffer);
    if (aggregate.version > 0 && aggregate.state.status === status) {
      return { account: { id, ...aggregate.state }, changed: false };
    }

    await aggregate.process(
      { type: AccountCommand.ChangeStatus, args: [{ status, reason }] },
      id.buffer
    );
    return { account: { id, ...aggregate.state }, changed: true };
  }
}
