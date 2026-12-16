import { ProjectionEventHandler } from '@exodus/arque/core';
import { EventType, MemberAccountStatusChangedEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountProjectionState } from '../libs/types';

export const MemberAccountStatusChangedEventHandler: ProjectionEventHandler<
  MemberAccountStatusChangedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountStatusChanged,
  async handle({ state }, event) {
    await state.accounts.updateById(ObjectId.from(event.aggregate.id), {
      status: event.body.status,
      updatedAt: event.timestamp,
    });
  },
};
