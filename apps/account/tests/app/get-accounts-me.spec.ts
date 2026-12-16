import '../setup';
import { generateRegisterMemberInput } from '../helpers/generate-account';
import { AccountService } from '../../src/features/account/account.service';
import { setupFixture } from './fixture';

describe('GET /accounts/me', () => {
  test.concurrent('returns the caller right after creation (before the projection runs)', async () => {
    const { module, request, signAccessToken, teardown } = await setupFixture();
    try {
      const input = generateRegisterMemberInput();
      const account = await module.get(AccountService).registerMember(input);

      const token = await signAccessToken({ id: account.id });
      const response = await request.get('/accounts/me').set('Authorization', `Bearer ${token}`).expect(200);

      expect(response.body).toMatchObject({ id: account.id.toString(), email: input.email, username: input.username });
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects a missing token', async () => {
    const { request, teardown } = await setupFixture();
    try {
      await request.get('/accounts/me').expect(401);
    } finally {
      await teardown();
    }
  });
});
