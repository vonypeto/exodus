import { ProjectionEventHandler } from '@exodus/arque/core';
import { EventType, MemberAccountCreatedEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountProjectionState } from '../libs/types';

export const MemberAccountCreatedEventHandler: ProjectionEventHandler<
  MemberAccountCreatedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountCreated,
  async handle({ state }, event) {
    const { email, username, roles, passwordHash } = event.body;
    await state.auth.createCredential({
      id: ObjectId.from(event.aggregate.id),
      email,
      username,
      roles,
      passwordHash,
      createdAt: event.timestamp,
    });
  },
};
