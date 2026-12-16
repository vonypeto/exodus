import '../setup';
import { AccountStatus, AccountType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { InMemoryRepository } from '@exodus/repository';
import { ACCOUNT_PROJECTION_HANDLERS } from '../../src/apps/account-projection/account-projection.module';
import { MemberAccountCreatedEventHandler } from '../../src/apps/account-projection/handlers/member-account-created.handler';
import { MemberAccountProfileUpdatedEventHandler } from '../../src/apps/account-projection/handlers/member-account-profile-updated.handler';
import { MemberAccountStatusChangedEventHandler } from '../../src/apps/account-projection/handlers/member-account-status-changed.handler';
import type { Account } from '../../src/features/account/repositories/account.repository';
import {
  generateMemberAccountCreatedEvent,
  generateMemberAccountProfileUpdatedEvent,
  generateMemberAccountStatusChangedEvent,
} from '../helpers/generate-account-events';

function setupState() {
  return { accounts: new InMemoryRepository<Account>(['email', 'username']) };
}

describe('account projection', () => {
  test('registers exactly one handler per event type', () => {
    const types = ACCOUNT_PROJECTION_HANDLERS.map((handler) => handler.type);
    expect(new Set(types).size).toBe(types.length);
  });

  test('MemberAccountCreated builds the read model and is replay-safe', async () => {
    const state = setupState();
    const event = generateMemberAccountCreatedEvent();

    await MemberAccountCreatedEventHandler.handle({ state } as never, event as never);
    await MemberAccountCreatedEventHandler.handle({ state } as never, event as never);

    const account = await state.accounts.findById(ObjectId.from(event.aggregate.id));
    expect(account).toMatchObject({
      email: event.body.email,
      type: AccountType.Member,
      status: AccountStatus.ACTIVE,
    });
    expect(account).not.toHaveProperty('passwordHash');
    expect(await state.accounts.count()).toBe(1);
  });

  test('MemberAccountProfileUpdated sets the profile fields absolutely', async () => {
    const state = setupState();
    const created = generateMemberAccountCreatedEvent();
    const id = ObjectId.from(created.aggregate.id);
    await MemberAccountCreatedEventHandler.handle({ state } as never, created as never);

    const updated = generateMemberAccountProfileUpdatedEvent(id);
    await MemberAccountProfileUpdatedEventHandler.handle({ state } as never, updated as never);
    await MemberAccountProfileUpdatedEventHandler.handle({ state } as never, updated as never);

    expect(await state.accounts.findById(id)).toMatchObject(updated.body);
  });

  test('MemberAccountStatusChanged updates the status', async () => {
    const state = setupState();
    const created = generateMemberAccountCreatedEvent();
    const id = ObjectId.from(created.aggregate.id);
    await MemberAccountCreatedEventHandler.handle({ state } as never, created as never);

    await MemberAccountStatusChangedEventHandler.handle(
      { state } as never,
      generateMemberAccountStatusChangedEvent(id, AccountStatus.SUSPENDED) as never
    );

    expect((await state.accounts.findById(id))?.status).toBe(AccountStatus.SUSPENDED);
  });
});
