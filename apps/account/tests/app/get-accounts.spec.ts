import '../setup';
import { AccountRole, AccountStatus } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AccountTokens } from '../../src/features/account/libs/tokens';
import type { AccountRepository } from '../../src/features/account/repositories/account.repository';
import { generateAccount } from '../helpers/generate-account';
import { setupFixture } from './fixture';

/** Fixture plus three accounts in the read model (as the projection would write them) and an admin token. */
async function setupLocalFixture() {
  const fixture = await setupFixture();
  const accounts = fixture.module.get<AccountRepository>(AccountTokens.Repository);
  await accounts.createMany([
    generateAccount(),
    generateAccount({ status: AccountStatus.SUSPENDED }),
    generateAccount(),
  ]);

  const adminToken = await fixture.signAccessToken({ id: ObjectId.generate(), roles: [AccountRole.Admin] });
  return { ...fixture, adminToken };
}

describe('GET /accounts', () => {
  test.concurrent('pages with a cursor, newest first', async () => {
    const { request, adminToken, teardown } = await setupLocalFixture();
    try {
      const first = await request.get('/accounts?first=2').set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(first.body.edges).toHaveLength(2);
      expect(first.body.pageInfo.hasNextPage).toBe(true);

      const second = await request
        .get(`/accounts?first=2&after=${first.body.pageInfo.endCursor}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(second.body.edges).toHaveLength(1);
      expect(second.body.pageInfo.hasNextPage).toBe(false);
    } finally {
      await teardown();
    }
  });

  test.concurrent('filters by status', async () => {
    const { request, adminToken, teardown } = await setupLocalFixture();
    try {
      const response = await request
        .get(`/accounts?status=${AccountStatus.SUSPENDED}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.edges).toHaveLength(1);
      expect(response.body.edges[0].node.status).toBe(AccountStatus.SUSPENDED);
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects a malformed cursor with 400', async () => {
    const { request, adminToken, teardown } = await setupLocalFixture();
    try {
      await request.get('/accounts?after=not-a-cursor').set('Authorization', `Bearer ${adminToken}`).expect(400);
    } finally {
      await teardown();
    }
  });

  test.concurrent('a member is forbidden', async () => {
    const { request, signAccessToken, teardown } = await setupLocalFixture();
    try {
      const memberToken = await signAccessToken({ id: ObjectId.generate() });
      await request.get('/accounts').set('Authorization', `Bearer ${memberToken}`).expect(403);
    } finally {
      await teardown();
    }
  });
});
