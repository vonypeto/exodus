import { Event } from '@exodus/arque/core';
import type { AsyncEvent } from '@exodus/async-event-module';
import { ObjectId } from '@exodus/object-id';
import { EventType } from './event';

export enum AccountType {
  Member = 'MEMBER',
}

export enum AccountRole {
  Member = 'MEMBER',
  Admin = 'ADMIN',
}

export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING',
  DELETED = 'DELETED',
}

/** Statuses that must block sign-in and revoke existing sessions. */
export const BLOCKED_ACCOUNT_STATUSES: readonly AccountStatus[] = [
  AccountStatus.SUSPENDED,
  AccountStatus.DELETED,
  AccountStatus.INACTIVE,
];

export type AccountProfile = {
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
};

/**
 * Event payloads are immutable and fan out to every consumer:
 * they must never carry secrets such as passwords or tokens.
 */
export type MemberAccountCreatedEvent = Event<
  EventType.MemberAccountCreated,
  { email: string; username: string; roles: AccountRole[] }
>;

export type MemberAccountProfileUpdatedEvent = Event<
  EventType.MemberAccountProfileUpdated,
  AccountProfile
>;

export type MemberAccountStatusChangedEvent = Event<
  EventType.MemberAccountStatusChanged,
  { status: AccountStatus; reason?: string }
>;

/**
 * Integration events: published by the account service on the async-event bus
 * so other services (auth, notifications) can react without reading its store.
 */
export const AccountIntegrationEvents = {
  Created: 'AccountCreated',
  StatusChanged: 'AccountStatusChanged',
} as const;

/** Async-event context (topic `async-event-<context>`) each service consumes. */
export const AsyncEventContexts = {
  Account: 'account',
  Auth: 'auth',
} as const;

export type AccountCreatedAsyncEvent = AsyncEvent<
  typeof AccountIntegrationEvents.Created,
  { account: ObjectId; email: string; username: string }
>;

export type AccountStatusChangedAsyncEvent = AsyncEvent<
  typeof AccountIntegrationEvents.StatusChanged,
  { account: ObjectId; status: AccountStatus; reason?: string }
>;
