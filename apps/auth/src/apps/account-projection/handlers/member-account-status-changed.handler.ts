import { ProjectionEventHandler } from '@exodus/arque/core';
import {
  AccountStatus,
  BLOCKED_ACCOUNT_STATUSES,
  EventType,
  MemberAccountStatusChangedEvent,
} from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountProjectionState } from '../libs/types';

export const MemberAccountStatusChangedEventHandler: ProjectionEventHandler<
  MemberAccountStatusChangedEvent,
  AccountProjectionState
> = {
  type: EventType.MemberAccountStatusChanged,
  async handle({ state }, event) {
    const id = ObjectId.from(event.aggregate.id);
    if (BLOCKED_ACCOUNT_STATUSES.includes(event.body.status)) {
      await state.auth.disableAccount(id);
    } else if (event.body.status === AccountStatus.ACTIVE) {
      await state.auth.enableAccount(id);
    }
  },
};
