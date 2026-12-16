import '../setup';
import { registerUser } from '../helpers/register-user';
import { setupFixture } from './fixture';

describe('GET /auth/me', () => {
  test.concurrent('returns the signed-in identity without secrets', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const { input, tokens } = await registerUser(request);

      const me = await request.get('/auth/me').set('Authorization', `Bearer ${tokens.accessToken}`).expect(200);

      expect(me.body).toMatchObject({ email: input.email, username: input.username, status: 'ACTIVE' });
      expect(me.body).not.toHaveProperty('passwordHash');
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects a missing token', async () => {
    const { request, teardown } = await setupFixture();
    try {
      await request.get('/auth/me').expect(401);
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects a refresh token used as an access token', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const { tokens } = await registerUser(request);

      await request.get('/auth/me').set('Authorization', `Bearer ${tokens.refreshToken}`).expect(401);
    } finally {
      await teardown();
    }
  });
});
