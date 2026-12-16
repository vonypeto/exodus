import '../setup';
import { generateSignedInUser } from '../helpers/generate-signed-in-user';
import { setupFixture } from './fixture';

describe('POST /auth/refresh', () => {
  test.concurrent('rotates the refresh token', async () => {
    const fixture = await setupFixture();
    const { request, teardown } = fixture;
    try {
      const { tokens } = await generateSignedInUser(fixture);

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
    const fixture = await setupFixture();
    const { request, teardown } = fixture;
    try {
      const { tokens } = await generateSignedInUser(fixture);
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
