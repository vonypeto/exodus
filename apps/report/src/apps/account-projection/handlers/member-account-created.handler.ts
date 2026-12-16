import { ProjectionEventHandler } from '@exodus/arque/core';
import { EventType, MemberAccountCreatedEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ReportProjectionState } from '../libs/types';

export const MemberAccountCreatedEventHandler: ProjectionEventHandler<
  MemberAccountCreatedEvent,
  ReportProjectionState
> = {
  type: EventType.MemberAccountCreated,
  async handle({ state }, event) {
    await state.reports.recordAccount(ObjectId.from(event.aggregate.id), event.timestamp);
  },
};
