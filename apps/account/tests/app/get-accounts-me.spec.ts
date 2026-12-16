import '../setup';
import { INTERNAL_API_KEY_HEADER } from '@exodus/auth-guard';
import { ObjectId } from '@exodus/object-id';
import { generateCreateAccountInput } from '../helpers/generate-account';
import { TEST_INTERNAL_API_KEY, setupFixture } from './fixture';

describe('GET /accounts/me', () => {
  test.concurrent('returns the caller right after creation (before the projection runs)', async () => {
    const { request, signAccessToken, teardown } = await setupFixture();
    try {
      const input = generateCreateAccountInput();
      await request.post('/internal/accounts').set(INTERNAL_API_KEY_HEADER, TEST_INTERNAL_API_KEY).send(input).expect(201);

      const token = await signAccessToken({ id: ObjectId.from(input.id) });
      const response = await request.get('/accounts/me').set('Authorization', `Bearer ${token}`).expect(200);

      expect(response.body).toMatchObject({ id: input.id, email: input.email, username: input.username });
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
