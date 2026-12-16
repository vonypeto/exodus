import { Injectable, Logger } from '@nestjs/common';
import { AsyncEventDispatcherService, AsyncEventHandler } from '@exodus/async-event-module';
import {
  AccountAlreadyExistsError,
  AccountAsyncEventTargets,
  AccountAsyncEventType,
  AuthAsyncEventType,
} from '@exodus/common';
import type { AccountCreatedAsyncEvent, MemberRegisteredAsyncEvent } from '@exodus/common';
import { AccountService } from '../../features/account/account.service';

const DEDUPLICATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Account async-event consumers (`--mode asyncevent`, topic `async-event-account`).
 * Handlers must be idempotent: Kafka delivers at least once.
 */
@Injectable()
export class AccountAsyncEventService {
  private readonly logger = new Logger(AccountAsyncEventService.name);

  constructor(
    private readonly accounts: AccountService,
    private readonly dispatcher: AsyncEventDispatcherService
  ) {}

  /** Creates the member account for a new registration (idempotent on the account id). */
  @AsyncEventHandler(AuthAsyncEventType.MemberRegistered, {
    deduplication: { ttl: DEDUPLICATION_TTL_MS },
  })
  async handleMemberRegisteredAsyncEvent(event: MemberRegisteredAsyncEvent) {
    const { account: id, email, username } = event.payload;

    let result: Awaited<ReturnType<AccountService['createMemberAccount']>>;
    try {
      result = await this.accounts.createMemberAccount({ id, email, username });
    } catch (error) {
      // Same id, different identity: a retry cannot fix it, so skip instead of redelivering forever.
      if (error instanceof AccountAlreadyExistsError) {
        this.logger.error(`account id already used by another identity: account=${id.toString()}`);
        return;
      }
      throw error;
    }

    // Dispatched on every delivery (not only when `created`), so a failed dispatch is
    // retried with the event. The event id is the account id, so the AccountCreated
    // handler's deduplication runs the welcome flow once per account.
    await this.dispatcher.dispatch<AccountCreatedAsyncEvent>(
      [...AccountAsyncEventTargets[AccountAsyncEventType.Created]],
      {
        id,
        type: AccountAsyncEventType.Created,
        payload: { account: id, email: result.account.email, username: result.account.username },
        timestamp: new Date(),
      },
      { category: 'LOW' }
    );
  }

  /** Replace the log with real side effects (welcome email, CRM sync). */
  @AsyncEventHandler(AccountAsyncEventType.Created, {
    deduplication: { ttl: DEDUPLICATION_TTL_MS },
  })
  async handleAccountCreatedAsyncEvent(event: AccountCreatedAsyncEvent) {
    this.logger.log(`welcome flow started for account ${event.payload.account.toString()}`);
  }
}
