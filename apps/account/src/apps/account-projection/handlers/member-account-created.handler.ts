import { ProjectionEventHandler } from '@exodus/arque/core';
import { AccountStatus, AccountType, EventType, MemberAccountCreatedEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { DuplicateKeyError } from '@exodus/repository';
import { AccountProjectionState } from '../libs/types';

export const MemberAccountCreatedEventHandler: ProjectionEventHandler<
  MemberAccountCreatedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountCreated,
  async handle({ state }, event) {
    try {
      // The password hash is for auth's projection; the read model never stores it.
      const { email, username, roles } = event.body;
      await state.accounts.create({
        id: ObjectId.from(event.aggregate.id),
        email,
        username,
        roles,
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
