import {
  AccountAlreadyExistsError,
  AccountDeletedError,
  AccountNotFoundError,
  AccountRole,
  AccountStatus,
  AccountType,
  EventType,
} from '@exodus/common';
import {
  AccountCommand,
  AccountState,
  accountCommandHandlers,
  accountEventHandlers,
} from './account.aggregate';

const commandHandler = (type: AccountCommand) =>
  accountCommandHandlers.find((handler) => handler.type === type)!;
const eventHandler = (type: EventType) =>
  accountEventHandlers.find((handler) => handler.type === type)!;

const aggregate = { id: Buffer.alloc(16), version: 0 };
const now = new Date('2026-01-01T00:00:00.000Z');

const activeState: AccountState = {
  email: 'ada@example.com',
  username: 'ada',
  type: AccountType.Member,
  roles: [AccountRole.Member],
  status: AccountStatus.ACTIVE,
  createdAt: now,
  updatedAt: now,
};

/** Calls a command handler the way Arque does: (ctx, command, ...command.args). */
function decide(type: AccountCommand, version: number, state: AccountState, args: unknown[]) {
  const handler = commandHandler(type) as unknown as {
    handle: (ctx: unknown, command: unknown, ...rest: unknown[]) => unknown;
  };
  return handler.handle({ aggregate: { ...aggregate, version }, state }, { type, args }, ...args);
}

describe('Account aggregate', () => {
  describe('CreateMemberAccount', () => {
    test('emits MemberAccountCreated with the password hash, never a plaintext password', () => {
      const body = { email: 'ada@example.com', username: 'ada', roles: [AccountRole.Member], passwordHash: 'scrypt$1024$8$1$c2FsdA==$aGFzaA==' };
      const event = decide(AccountCommand.CreateMemberAccount, 0, undefined as never, [body]);

      expect(event).toEqual({ type: EventType.MemberAccountCreated, body });
    });

    test('rejects a second create on the same aggregate', () => {
      expect(() => decide(AccountCommand.CreateMemberAccount, 1, activeState, [{}])).toThrow(
        AccountAlreadyExistsError
      );
    });
  });

  describe('UpdateProfile / ChangeStatus', () => {
    test('require an existing account', () => {
      expect(() => decide(AccountCommand.UpdateProfile, 0, undefined as never, [{}])).toThrow(
        AccountNotFoundError
      );
      expect(() =>
        decide(AccountCommand.ChangeStatus, 0, undefined as never, [{ status: AccountStatus.SUSPENDED }])
      ).toThrow(AccountNotFoundError);
    });

    test('are rejected once the account is deleted', () => {
      const deleted = { ...activeState, status: AccountStatus.DELETED };
      expect(() => decide(AccountCommand.UpdateProfile, 3, deleted, [{ firstName: 'A' }])).toThrow(
        AccountDeletedError
      );
    });
  });

  describe('event handlers', () => {
    test('MemberAccountCreated starts an ACTIVE member and keeps the hash out of the state', () => {
      const state = eventHandler(EventType.MemberAccountCreated).handle(
        { aggregate, state: undefined as never },
        {
          type: EventType.MemberAccountCreated,
          body: { email: 'ada@example.com', username: 'ada', roles: [AccountRole.Member], passwordHash: 'scrypt$1024$8$1$c2FsdA==$aGFzaA==' },
          timestamp: now,
        } as never
      );
      expect(state).toEqual(activeState);
    });

    test('MemberAccountStatusChanged updates status and updatedAt only', () => {
      const later = new Date('2026-02-01T00:00:00.000Z');
      const state = eventHandler(EventType.MemberAccountStatusChanged).handle(
        { aggregate, state: activeState },
        {
          type: EventType.MemberAccountStatusChanged,
          body: { status: AccountStatus.SUSPENDED },
          timestamp: later,
        } as never
      );
      expect(state).toEqual({ ...activeState, status: AccountStatus.SUSPENDED, updatedAt: later });
    });
  });
});
