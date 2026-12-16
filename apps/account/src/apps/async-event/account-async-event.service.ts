import { Injectable, Logger } from '@nestjs/common';
import { AsyncEventHandler } from '@exodus/async-event-module';
import { AccountAsyncEventType } from '@exodus/common';
import type { AccountCreatedAsyncEvent } from '@exodus/common';

const DEDUPLICATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Account async-event consumers (`--mode asyncevent`, topic `async-event-account`).
 * Replace the log with real side effects (welcome email, CRM sync). Handlers
 * must be idempotent: Kafka delivers at least once.
 */
@Injectable()
export class AccountAsyncEventService {
  private readonly logger = new Logger(AccountAsyncEventService.name);

  @AsyncEventHandler(AccountAsyncEventType.Created, {
    deduplication: { ttl: DEDUPLICATION_TTL_MS },
  })
  async handleAccountCreatedAsyncEvent(event: AccountCreatedAsyncEvent) {
    this.logger.log(`welcome flow started for account ${event.payload.account.toString()}`);
  }
}
