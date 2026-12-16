import { Event } from '@exodus/arque/core';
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
 * Event payloads are immutable and fan out to every consumer. A plaintext
 * password or token never goes in an event. `passwordHash` (scrypt) is the one
 * exception, as in Opexa: the auth projection builds sign-in credentials from it,
 * and every other consumer ignores it (the account read model never stores it).
 */
export type MemberAccountCreatedEvent = Event<
  EventType.MemberAccountCreated,
  { email: string; username: string; roles: AccountRole[]; passwordHash: string }
>;

export type MemberAccountProfileUpdatedEvent = Event<
  EventType.MemberAccountProfileUpdated,
  AccountProfile
>;

export type MemberAccountStatusChangedEvent = Event<
  EventType.MemberAccountStatusChanged,
  { status: AccountStatus; reason?: string }
>;

