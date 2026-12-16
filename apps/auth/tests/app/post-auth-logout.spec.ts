import '../setup';
import { generateSignedInUser } from '../helpers/generate-signed-in-user';
import { setupFixture } from './fixture';

describe('POST /auth/logout', () => {
  test.concurrent('revokes the session so its refresh token stops working', async () => {
    const fixture = await setupFixture();
    const { request, teardown } = fixture;
    try {
      const { tokens } = await generateSignedInUser(fixture);

      await request.post('/auth/logout').set('Authorization', `Bearer ${tokens.accessToken}`).expect(204);

      await request.post('/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);
    } finally {
      await teardown();
    }
  });

  test.concurrent('requires an access token', async () => {
    const fixture = await setupFixture();
    const { request, teardown } = fixture;
    try {
      await request.post('/auth/logout').expect(401);
    } finally {
      await teardown();
    }
  });
});
