import '../setup';
import { AccountStatus, EventType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import { ACCOUNT_PROJECTION_HANDLERS } from '../../src/apps/account-projection/account-projection.module';
import { MemberAccountCreatedEventHandler } from '../../src/apps/account-projection/handlers/member-account-created.handler';
import { MemberAccountStatusChangedEventHandler } from '../../src/apps/account-projection/handlers/member-account-status-changed.handler';

function setupState() {
  return { reports: { recordAccount: jest.fn(), recordStatus: jest.fn() } };
}

describe('report account projection', () => {
  test('registers exactly one handler per event type', () => {
    const types = ACCOUNT_PROJECTION_HANDLERS.map((handler) => handler.type);
    expect(new Set(types).size).toBe(types.length);
  });

  test('MemberAccountCreated records the account with its creation time', async () => {
    const state = setupState();
    const id = ObjectId.generate(ObjectType.Account);
    const timestamp = new Date();

    await MemberAccountCreatedEventHandler.handle({ state } as never, {
      type: EventType.MemberAccountCreated,
      aggregate: { id: id.buffer, version: 1 },
      body: {},
      timestamp,
    } as never);

    expect(state.reports.recordAccount).toHaveBeenCalledWith(id, timestamp);
  });

  test('MemberAccountStatusChanged records the new status', async () => {
    const state = setupState();
    const id = ObjectId.generate(ObjectType.Account);
    const timestamp = new Date();

    await MemberAccountStatusChangedEventHandler.handle({ state } as never, {
      type: EventType.MemberAccountStatusChanged,
      aggregate: { id: id.buffer, version: 2 },
      body: { status: AccountStatus.DELETED },
      timestamp,
    } as never);

    expect(state.reports.recordStatus).toHaveBeenCalledWith(id, AccountStatus.DELETED, timestamp);
  });
});
