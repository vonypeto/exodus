import { Injectable, Logger } from '@nestjs/common';
import { AsyncEventHandler } from '@exodus/async-event-module';
import {
  AccountIntegrationEvents,
  AccountStatus,
  BLOCKED_ACCOUNT_STATUSES,
} from '@exodus/common';
import type { AccountStatusChangedAsyncEvent } from '@exodus/common';
import { AuthService } from '../features/auth/auth.service';

const DEDUPLICATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Keeps sign-in in step with the account lifecycle: blocking statuses disable
 * the credential and revoke every session; re-activation re-enables sign-in.
 * Idempotent: applying the same event twice has the same result.
 */
@Injectable()
export class AccountStatusChangedHandler {
  private readonly logger = new Logger(AccountStatusChangedHandler.name);

  constructor(private readonly auth: AuthService) {}

  @AsyncEventHandler(AccountIntegrationEvents.StatusChanged, {
    deduplication: { ttl: DEDUPLICATION_TTL_MS },
  })
  async handle(event: AccountStatusChangedAsyncEvent) {
    const { account, status } = event.payload;
    if (BLOCKED_ACCOUNT_STATUSES.includes(status)) {
      await this.auth.disableAccount(account);
      this.logger.log(`disabled sign-in: account=${account.toString()} status=${status}`);
    } else if (status === AccountStatus.ACTIVE) {
      await this.auth.enableAccount(account);
    }
  }
}
