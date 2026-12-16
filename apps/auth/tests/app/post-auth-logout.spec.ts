import '../setup';
import { registerUser } from '../helpers/register-user';
import { setupFixture } from './fixture';

describe('POST /auth/logout', () => {
  test.concurrent('revokes the session so its refresh token stops working', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const { tokens } = await registerUser(request);

      await request.post('/auth/logout').set('Authorization', `Bearer ${tokens.accessToken}`).expect(204);

      await request.post('/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);
    } finally {
      await teardown();
    }
  });

  test.concurrent('requires an access token', async () => {
    const { request, teardown } = await setupFixture();
    try {
      await request.post('/auth/logout').expect(401);
    } finally {
      await teardown();
    }
  });
});
