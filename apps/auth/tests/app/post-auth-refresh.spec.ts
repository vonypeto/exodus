import '../setup';
import { registerUser } from '../helpers/register-user';
import { setupFixture } from './fixture';

describe('POST /auth/refresh', () => {
  test.concurrent('rotates the refresh token', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const { tokens } = await registerUser(request);

      const refreshed = await request
        .post('/auth/refresh')
        .send({ refreshToken: tokens.refreshToken })
        .expect(200);

      expect(refreshed.body.refreshToken).not.toBe(tokens.refreshToken);
    } finally {
      await teardown();
    }
  });

  test.concurrent('reusing a rotated token revokes the whole family (theft detection)', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const { tokens } = await registerUser(request);
      const refreshed = await request
        .post('/auth/refresh')
        .send({ refreshToken: tokens.refreshToken })
        .expect(200);

      await request.post('/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);
      await request.post('/auth/refresh').send({ refreshToken: refreshed.body.refreshToken }).expect(401);
    } finally {
      await teardown();
    }
  });
});
