import { AccountRole, AccountStatus, EventType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { InMemoryRepository } from '@exodus/repository';
import { Account } from '../../features/account/account.types';
import {
  MemberAccountCreatedHandler,
  MemberAccountStatusChangedHandler,
} from './account-projection.handlers';

const id = ObjectId.generate();
const timestamp = new Date('2026-01-01T00:00:00.000Z');

const createdEvent = {
  type: EventType.MemberAccountCreated,
  aggregate: { id: id.buffer, version: 1 },
  body: { email: 'ada@example.com', username: 'ada', roles: [AccountRole.Member] },
  timestamp,
} as never;

describe('account projection handlers', () => {
  test('MemberAccountCreated builds the read model and is replay-safe', async () => {
    const accounts = new InMemoryRepository<Account>(['email', 'username']);

    await MemberAccountCreatedHandler.handle({ state: { accounts } }, createdEvent);
    await MemberAccountCreatedHandler.handle({ state: { accounts } }, createdEvent);

    const account = await accounts.findById(id);
    expect(account).toMatchObject({ email: 'ada@example.com', status: AccountStatus.ACTIVE });
    expect(await accounts.count()).toBe(1);
  });

  test('MemberAccountStatusChanged updates the status', async () => {
    const accounts = new InMemoryRepository<Account>();
    await MemberAccountCreatedHandler.handle({ state: { accounts } }, createdEvent);

    await MemberAccountStatusChangedHandler.handle({ state: { accounts } }, {
      type: EventType.MemberAccountStatusChanged,
      aggregate: { id: id.buffer, version: 2 },
      body: { status: AccountStatus.SUSPENDED },
      timestamp,
    } as never);

    expect((await accounts.findById(id))?.status).toBe(AccountStatus.SUSPENDED);
  });
});
