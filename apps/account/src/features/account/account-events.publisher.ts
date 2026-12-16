import { Injectable } from '@nestjs/common';
import { AsyncEventDispatcherService } from '@exodus/async-event-module';
import { ObjectId } from '@exodus/object-id';
import {
  AccountCreatedAsyncEvent,
  AccountIntegrationEvents,
  AccountStatus,
  AccountStatusChangedAsyncEvent,
  AsyncEventContexts,
} from '@exodus/common';
import { Account } from './account.types';

/** Publishes integration events other services react to (DIP: services depend on this). */
export interface AccountEventsPublisher {
  accountCreated(account: Pick<Account, 'id' | 'email' | 'username'>): Promise<void>;
  accountStatusChanged(id: ObjectId, status: AccountStatus, reason?: string): Promise<void>;
}

/** Kafka-backed implementation using the async-event bus. */
@Injectable()
export class AsyncEventAccountEventsPublisher implements AccountEventsPublisher {
  constructor(private readonly dispatcher: AsyncEventDispatcherService) {}

  async accountCreated(account: Pick<Account, 'id' | 'email' | 'username'>) {
    const event: AccountCreatedAsyncEvent = {
      id: ObjectId.generate(),
      type: AccountIntegrationEvents.Created,
      payload: { account: account.id, email: account.email, username: account.username },
      timestamp: new Date(),
    };
    await this.dispatcher.dispatch([AsyncEventContexts.Account], event, { category: 'LOW' });
  }

  async accountStatusChanged(id: ObjectId, status: AccountStatus, reason?: string) {
    const event: AccountStatusChangedAsyncEvent = {
      id: ObjectId.generate(),
      type: AccountIntegrationEvents.StatusChanged,
      payload: { account: id, status, reason },
      timestamp: new Date(),
    };
    await this.dispatcher.dispatch([AsyncEventContexts.Auth], event, { category: 'HIGH' });
  }
}
