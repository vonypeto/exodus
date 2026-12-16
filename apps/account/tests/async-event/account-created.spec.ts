import '../setup';
import { Logger } from '@nestjs/common';
import { AccountAsyncEventType } from '@exodus/common';
import type { AccountCreatedAsyncEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountAsyncEventService } from '../../src/apps/async-event/account-async-event.service';
import { setupFixture } from './fixture';

describe('AccountCreated', () => {
  test.concurrent('starts the welcome flow for the new account', async () => {
    const { module, teardown } = await setupFixture();
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      const event: AccountCreatedAsyncEvent = {
        id: ObjectId.generate(),
        type: AccountAsyncEventType.Created,
        payload: { account: ObjectId.generate(), email: 'ada@example.com', username: 'ada' },
        timestamp: new Date(),
      };

      await module.get(AccountAsyncEventService).handleAccountCreatedAsyncEvent(event);

      expect(log).toHaveBeenCalledWith(expect.stringContaining(event.payload.account.toString()));
    } finally {
      log.mockRestore();
      await teardown();
    }
  });
});
