import type { AsyncEvent } from '@exodus/async-event-module';
import { ObjectId } from '@exodus/object-id';
import { AccountStatus } from '../account';
import { AsyncEventContexts } from './common';

/**
 * Account integration events: dispatched by the account service's entry layer
 * (controllers) on the async-event bus so other services react without reading
 * its event store.
 */
export const AccountAsyncEventType = {
  Created: 'AccountCreated',
  StatusChanged: 'AccountStatusChanged',
} as const;

/** Contexts that receive each account event. */
export const AccountAsyncEventTargets = {
  [AccountAsyncEventType.Created]: [AsyncEventContexts.Account],
  [AccountAsyncEventType.StatusChanged]: [AsyncEventContexts.Auth],
} as const;

export type AccountCreatedAsyncEvent = AsyncEvent<
  typeof AccountAsyncEventType.Created,
  { account: ObjectId; email: string; username: string }
>;

export type AccountStatusChangedAsyncEvent = AsyncEvent<
  typeof AccountAsyncEventType.StatusChanged,
  { account: ObjectId; status: AccountStatus; reason?: string }
>;
