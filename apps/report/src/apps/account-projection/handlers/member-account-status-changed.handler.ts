import { ProjectionEventHandler } from '@exodus/arque/core';
import { EventType, MemberAccountStatusChangedEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ReportProjectionState } from '../libs/types';

export const MemberAccountStatusChangedEventHandler: ProjectionEventHandler<
  MemberAccountStatusChangedEvent,
  ReportProjectionState
> = {
  type: EventType.MemberAccountStatusChanged,
  async handle({ state }, event) {
    await state.reports.recordStatus(ObjectId.from(event.aggregate.id), event.body.status, event.timestamp);
  },
};
