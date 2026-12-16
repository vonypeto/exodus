import '../setup';
import { AccountAsyncEventType, AccountStatus } from '@exodus/common';
import type { AccountStatusChangedAsyncEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountAsyncEventService } from '../../src/apps/async-event/account-async-event.service';
import { CredentialStatus } from '../../src/features/credential/repositories/credential.repository';
import type { CredentialRepository } from '../../src/features/credential/repositories/credential.repository';
import { AuthTokens } from '../../src/features/auth/libs/tokens';
import type { SessionRepository } from '../../src/features/session/repositories/session.repository';
import { generateCredential } from '../helpers/generate-credential';
import { generateSession } from '../helpers/generate-session';
import { setupFixture } from './fixture';

function generateAccountStatusChangedEvent(
  account: ObjectId,
  status: AccountStatus
): AccountStatusChangedAsyncEvent {
  return {
    id: ObjectId.generate(),
    type: AccountAsyncEventType.StatusChanged,
    payload: { account, status },
    timestamp: new Date(),
  };
}

/** Fixture plus an active credential with two live sessions. */
async function setupLocalFixture() {
  const fixture = await setupFixture();
  const credentials = fixture.module.get<CredentialRepository>(AuthTokens.CredentialRepository);
  const sessions = fixture.module.get<SessionRepository>(AuthTokens.SessionRepository);

  const credential = generateCredential();
  await credentials.create(credential);
  await sessions.createMany([generateSession(credential.id), generateSession(credential.id)]);

  return {
    ...fixture,
    service: fixture.module.get(AccountAsyncEventService),
    credentials,
    sessions,
    credential,
  };
}

describe('AccountStatusChanged', () => {
  test.concurrent('a suspension disables sign-in and revokes every session', async () => {
    const { service, credentials, sessions, credential, teardown } = await setupLocalFixture();
    try {
      await service.handleAccountStatusChangedAsyncEvent(
        generateAccountStatusChangedEvent(credential.id, AccountStatus.SUSPENDED)
      );

      expect((await credentials.findById(credential.id))?.status).toBe(CredentialStatus.DISABLED);
      expect(await sessions.count({ account: credential.id, revokedAt: null })).toBe(0);
    } finally {
      await teardown();
    }
  });

  test.concurrent('is idempotent: a replayed event changes nothing more', async () => {
    const { service, credentials, credential, teardown } = await setupLocalFixture();
    try {
      const event = generateAccountStatusChangedEvent(credential.id, AccountStatus.SUSPENDED);
      await service.handleAccountStatusChangedAsyncEvent(event);
      const afterFirst = await credentials.findById(credential.id);

      await service.handleAccountStatusChangedAsyncEvent(event);

      expect((await credentials.findById(credential.id))?.status).toBe(afterFirst?.status);
    } finally {
      await teardown();
    }
  });

  test.concurrent('re-activation enables sign-in again', async () => {
    const { service, credentials, credential, teardown } = await setupLocalFixture();
    try {
      await service.handleAccountStatusChangedAsyncEvent(
        generateAccountStatusChangedEvent(credential.id, AccountStatus.SUSPENDED)
      );
      await service.handleAccountStatusChangedAsyncEvent(
        generateAccountStatusChangedEvent(credential.id, AccountStatus.ACTIVE)
      );

      expect((await credentials.findById(credential.id))?.status).toBe(CredentialStatus.ACTIVE);
    } finally {
      await teardown();
    }
  });
});
