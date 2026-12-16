import { Injectable, Logger } from '@nestjs/common';
import { AsyncEventHandler } from '@exodus/async-event-module';
import { AccountIntegrationEvents } from '@exodus/common';
import type { AccountCreatedAsyncEvent } from '@exodus/common';

const DEDUPLICATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Example async-event consumer (`--mode async`). Replace the log with real
 * side effects (welcome email, CRM sync). Handlers must be idempotent: Kafka
 * delivers at least once.
 */
@Injectable()
export class AccountCreatedHandler {
  private readonly logger = new Logger(AccountCreatedHandler.name);

  @AsyncEventHandler(AccountIntegrationEvents.Created, {
    deduplication: { ttl: DEDUPLICATION_TTL_MS },
  })
  async handle(event: AccountCreatedAsyncEvent) {
    this.logger.log(`welcome flow started for account ${event.payload.account.toString()}`);
  }
}
