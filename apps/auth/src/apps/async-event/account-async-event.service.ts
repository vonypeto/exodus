import { Injectable, Logger } from '@nestjs/common';
import { AsyncEventHandler } from '@exodus/async-event-module';
import {
  AccountAsyncEventType,
  AccountStatus,
  BLOCKED_ACCOUNT_STATUSES,
} from '@exodus/common';
import type { AccountStatusChangedAsyncEvent } from '@exodus/common';
import { AuthService } from '../../features/auth/auth.service';

const DEDUPLICATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Reacts to account lifecycle events (`--mode asyncevent`, topic `async-event-auth`):
 * blocking statuses disable the credential and revoke every session;
 * re-activation re-enables sign-in. Idempotent: replays have the same result.
 */
@Injectable()
export class AccountAsyncEventService {
  private readonly logger = new Logger(AccountAsyncEventService.name);

  constructor(private readonly auth: AuthService) {}

  @AsyncEventHandler(AccountAsyncEventType.StatusChanged, {
    deduplication: { ttl: DEDUPLICATION_TTL_MS },
  })
  async handleAccountStatusChangedAsyncEvent(event: AccountStatusChangedAsyncEvent) {
    const { account, status } = event.payload;
    if (BLOCKED_ACCOUNT_STATUSES.includes(status)) {
      await this.auth.disableAccount(account);
      this.logger.log(`disabled sign-in: account=${account.toString()} status=${status}`);
    } else if (status === AccountStatus.ACTIVE) {
      await this.auth.enableAccount(account);
    }
  }
}
