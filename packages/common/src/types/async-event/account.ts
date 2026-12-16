import type { AsyncEvent } from '@exodus/async-event-module';
import { ObjectId } from '@exodus/object-id';

/**
 * Async events are for side effects after the fact (welcome email, CRM sync).
 * Creating or changing state is an aggregate command; state another service needs
 * comes from a projection of domain events. Each target context is one topic
 * (`async-event-<context>`), so `dispatch([Account, Wallet], …)` reaches both.
 */
export const AccountAsyncEventType = {
  Created: 'AccountCreated',
} as const;

export type AccountCreatedAsyncEvent = AsyncEvent<
  typeof AccountAsyncEventType.Created,
  { account: ObjectId; email: string; username: string }
>;
