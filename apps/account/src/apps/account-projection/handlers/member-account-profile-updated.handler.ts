import { ProjectionEventHandler } from '@exodus/arque/core';
import { EventType, MemberAccountProfileUpdatedEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountProjectionState } from '../libs/types';

/** Absolute values only, so a replay leaves the same row. */
export const MemberAccountProfileUpdatedEventHandler: ProjectionEventHandler<
  MemberAccountProfileUpdatedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountProfileUpdated,
  async handle({ state }, event) {
    await state.accounts.updateById(ObjectId.from(event.aggregate.id), {
      ...event.body,
      updatedAt: event.timestamp,
    });
  },
};
