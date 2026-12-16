import {
  Aggregate,
  AggregateFactory,
  Command,
  CommandHandler,
  EventHandler,
  StoreAdapter,
  StreamAdapter,
} from '@exodus/arque/core';
import {
  AccountAlreadyExistsError,
  AccountDeletedError,
  AccountNotFoundError,
  AccountProfile,
  AccountRole,
  AccountStatus,
  AccountType,
  EventType,
  MemberAccountCreatedEvent,
  MemberAccountProfileUpdatedEvent,
  MemberAccountStatusChangedEvent,
} from '@exodus/common';

export enum AccountCommand {
  CreateMemberAccount = 1,
  UpdateProfile = 2,
  ChangeStatus = 3,
}

export type CreateMemberAccountCommand = Command<
  AccountCommand.CreateMemberAccount,
  [{ email: string; username: string; roles: AccountRole[]; passwordHash: string }]
>;
export type UpdateProfileCommand = Command<
  AccountCommand.UpdateProfile,
  [AccountProfile]
>;
export type ChangeStatusCommand = Command<
  AccountCommand.ChangeStatus,
  [{ status: AccountStatus; reason?: string }]
>;

export type AccountState = AccountProfile & {
  email: string;
  username: string;
  type: AccountType;
  roles: AccountRole[];
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
};

type AccountCommandHandler =
  | CommandHandler<CreateMemberAccountCommand, MemberAccountCreatedEvent, AccountState>
  | CommandHandler<UpdateProfileCommand, MemberAccountProfileUpdatedEvent, AccountState>
  | CommandHandler<ChangeStatusCommand, MemberAccountStatusChangedEvent, AccountState>;

type AccountEventHandler =
  | EventHandler<MemberAccountCreatedEvent, AccountState>
  | EventHandler<MemberAccountProfileUpdatedEvent, AccountState>
  | EventHandler<MemberAccountStatusChangedEvent, AccountState>;

export type AccountAggregate = Aggregate<
  AccountState,
  AccountCommandHandler,
  AccountEventHandler
>;

const SNAPSHOT_INTERVAL = 10;

function assertExists(version: number) {
  if (version === 0) throw new AccountNotFoundError();
}

function assertNotDeleted(state: AccountState) {
  if (state.status === AccountStatus.DELETED) {
    throw new AccountDeletedError();
  }
}

/** Business rules: decide which events a command produces (pure, unit-testable). */
export const accountCommandHandlers: AccountCommandHandler[] = [
  {
    type: AccountCommand.CreateMemberAccount,
    handle(ctx, _, body) {
      if (ctx.aggregate.version > 0) {
        throw new AccountAlreadyExistsError();
      }
      return { type: EventType.MemberAccountCreated, body };
    },
  },
  {
    type: AccountCommand.UpdateProfile,
    handle(ctx, _, profile) {
      assertExists(ctx.aggregate.version);
      assertNotDeleted(ctx.state);
      return { type: EventType.MemberAccountProfileUpdated, body: profile };
    },
  },
  {
    type: AccountCommand.ChangeStatus,
    handle(ctx, _, body) {
      assertExists(ctx.aggregate.version);
      assertNotDeleted(ctx.state);
      return { type: EventType.MemberAccountStatusChanged, body };
    },
  },
];

/** State transitions: how each event changes the aggregate (pure, unit-testable). */
export const accountEventHandlers: AccountEventHandler[] = [
  {
    type: EventType.MemberAccountCreated,
    handle(_, event) {
      // The password hash is for the auth projection only: it never enters the state.
      const { email, username, roles } = event.body;
      return {
        email,
        username,
        roles,
        type: AccountType.Member,
        status: AccountStatus.ACTIVE,
        createdAt: event.timestamp,
        updatedAt: event.timestamp,
      };
    },
  },
  {
    type: EventType.MemberAccountProfileUpdated,
    handle({ state }, event) {
      return { ...state, ...event.body, updatedAt: event.timestamp };
    },
  },
  {
    type: EventType.MemberAccountStatusChanged,
    handle({ state }, event) {
      return { ...state, status: event.body.status, updatedAt: event.timestamp };
    },
  },
];

export function AccountAggregateFactory(store: StoreAdapter, stream: StreamAdapter) {
  return new AggregateFactory<AccountAggregate>(
    store,
    stream,
    accountCommandHandlers,
    accountEventHandlers,
    { snapshotInterval: SNAPSHOT_INTERVAL }
  );
}
