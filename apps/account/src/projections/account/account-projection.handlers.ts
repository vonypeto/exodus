import { ProjectionEventHandler } from '@exodus/arque/core';
import {
  AccountStatus,
  AccountType,
  EventType,
  MemberAccountCreatedEvent,
  MemberAccountProfileUpdatedEvent,
  MemberAccountStatusChangedEvent,
} from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { DuplicateKeyError } from '@exodus/repository';
import { AccountRepository } from '../../features/account/repositories/account.repository';

export type AccountProjectionState = { accounts: AccountRepository };

const accountId = (event: { aggregate: { id: Buffer } }) => ObjectId.from(event.aggregate.id);

export const MemberAccountCreatedHandler: ProjectionEventHandler<
  MemberAccountCreatedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountCreated,
  async handle({ state }, event) {
    try {
      await state.accounts.create({
        id: accountId(event),
        ...event.body,
        type: AccountType.Member,
        status: AccountStatus.ACTIVE,
        createdAt: event.timestamp,
        updatedAt: event.timestamp,
      });
    } catch (error) {
      // Replays after a crash re-deliver events: an existing row means "already applied".
      if (!(error instanceof DuplicateKeyError)) throw error;
    }
  },
};

export const MemberAccountProfileUpdatedHandler: ProjectionEventHandler<
  MemberAccountProfileUpdatedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountProfileUpdated,
  async handle({ state }, event) {
    await state.accounts.updateById(accountId(event), {
      ...event.body,
      updatedAt: event.timestamp,
    });
  },
};

export const MemberAccountStatusChangedHandler: ProjectionEventHandler<
  MemberAccountStatusChangedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountStatusChanged,
  async handle({ state }, event) {
    await state.accounts.updateById(accountId(event), {
      status: event.body.status,
      updatedAt: event.timestamp,
    });
  },
};

export const accountProjectionHandlers = [
  MemberAccountCreatedHandler,
  MemberAccountProfileUpdatedHandler,
  MemberAccountStatusChangedHandler,
];
