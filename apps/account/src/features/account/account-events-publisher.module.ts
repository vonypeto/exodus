import { Global, Module } from '@nestjs/common';
import { AsyncEventAccountEventsPublisher } from './account-events.publisher';
import { AccountTokens } from './libs/tokens';

/**
 * Provides the integration-event publisher to `AccountService`.
 * Only imported in modes that publish (the HTTP app); projections don't.
 */
@Global()
@Module({
  providers: [
    { provide: AccountTokens.EventsPublisher, useClass: AsyncEventAccountEventsPublisher },
  ],
  exports: [AccountTokens.EventsPublisher],
})
export class AccountEventsPublisherModule {}
