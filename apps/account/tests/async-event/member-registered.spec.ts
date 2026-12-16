import '../setup';
import { AccountAsyncEventType, AsyncEventContexts, AuthAsyncEventType } from '@exodus/common';
import type { MemberRegisteredAsyncEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountAsyncEventService } from '../../src/apps/async-event/account-async-event.service';
import { AccountQueryService } from '../../src/features/account/account-query.service';
import { generateCreateAccountInput } from '../helpers/generate-account';
import { setupFixture } from './fixture';

function generateMemberRegisteredEvent(
  payload = generateCreateAccountInput()
): MemberRegisteredAsyncEvent {
  return {
    id: ObjectId.generate(),
    type: AuthAsyncEventType.MemberRegistered,
    payload: { account: payload.id, email: payload.email, username: payload.username },
    timestamp: new Date(),
  };
}

describe('MemberRegistered', () => {
  test.concurrent('creates the member account and dispatches AccountCreated', async () => {
    const { module, dispatch, teardown } = await setupFixture();
    try {
      const event = generateMemberRegisteredEvent();

      await module.get(AccountAsyncEventService).handleMemberRegisteredAsyncEvent(event);

      const account = await module.get(AccountQueryService).findById(event.payload.account);
      expect(account).toMatchObject({ email: event.payload.email, username: event.payload.username });
      expect(dispatch).toHaveBeenCalledWith(
        [AsyncEventContexts.Account],
        expect.objectContaining({ type: AccountAsyncEventType.Created }),
        expect.anything()
      );
    } finally {
      await teardown();
    }
  });

  test.concurrent('a redelivered event creates nothing new and dispatches nothing', async () => {
    const { module, dispatch, teardown } = await setupFixture();
    try {
      const event = generateMemberRegisteredEvent();
      const consumer = module.get(AccountAsyncEventService);
      await consumer.handleMemberRegisteredAsyncEvent(event);
      dispatch.mockClear();

      await consumer.handleMemberRegisteredAsyncEvent(event);

      expect(dispatch).not.toHaveBeenCalled();
    } finally {
      await teardown();
    }
  });

  test.concurrent('an id already used by another identity is skipped, not retried', async () => {
    const { module, dispatch, teardown } = await setupFixture();
    try {
      const first = generateMemberRegisteredEvent();
      const consumer = module.get(AccountAsyncEventService);
      await consumer.handleMemberRegisteredAsyncEvent(first);
      dispatch.mockClear();
      const conflicting = generateMemberRegisteredEvent({
        ...generateCreateAccountInput(),
        id: first.payload.account,
      });

      await expect(consumer.handleMemberRegisteredAsyncEvent(conflicting)).resolves.toBeUndefined();

      const account = await module.get(AccountQueryService).findById(first.payload.account);
      expect(account?.email).toBe(first.payload.email);
      expect(dispatch).not.toHaveBeenCalled();
    } finally {
      await teardown();
    }
  });
});
