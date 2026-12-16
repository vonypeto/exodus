import type { AsyncEvent } from '@exodus/async-event-module';
import { ObjectId } from '@exodus/object-id';
import { AsyncEventContexts } from './common';

/**
 * Auth integration events: dispatched by the auth service's entry layer
 * (controllers) on the async-event bus. Services never call each other over
 * HTTP; they react to these events.
 */
export const AuthAsyncEventType = {
  MemberRegistered: 'MemberRegistered',
} as const;

/** Contexts that receive each auth event. */
export const AuthAsyncEventTargets = {
  // The account service creates the member account (idempotent on `account`).
  [AuthAsyncEventType.MemberRegistered]: [AsyncEventContexts.Account],
} as const;

export type MemberRegisteredAsyncEvent = AsyncEvent<
  typeof AuthAsyncEventType.MemberRegistered,
  { account: ObjectId; email: string; username: string }
>;
