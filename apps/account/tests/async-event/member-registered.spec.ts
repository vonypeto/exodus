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
      // The event id is the account id, so the welcome flow is deduplicated per account.
      expect(dispatch).toHaveBeenCalledWith(
        [AsyncEventContexts.Account],
        expect.objectContaining({ id: event.payload.account, type: AccountAsyncEventType.Created }),
        expect.anything()
      );
    } finally {
      await teardown();
    }
  });

  test.concurrent('a redelivery creates nothing new and re-sends the same AccountCreated (a failed dispatch is not lost)', async () => {
    const { module, dispatch, teardown } = await setupFixture();
    try {
      const event = generateMemberRegisteredEvent();
      const consumer = module.get(AccountAsyncEventService);
      dispatch.mockRejectedValueOnce(new Error('kafka unavailable'));
      await expect(consumer.handleMemberRegisteredAsyncEvent(event)).rejects.toThrow('kafka unavailable');

      await consumer.handleMemberRegisteredAsyncEvent(event);

      expect(dispatch).toHaveBeenLastCalledWith(
        [AsyncEventContexts.Account],
        expect.objectContaining({ id: event.payload.account, type: AccountAsyncEventType.Created }),
        expect.anything()
      );
      const account = await module.get(AccountQueryService).findById(event.payload.account);
      expect(account?.email).toBe(event.payload.email);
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
