import '../../setup';
import { registerUser } from '../../helpers/register-user';
import { setupPostgresFixture } from '../fixture';

/**
 * Same flow on PostgreSQL. Skipped while MongoDB is the active database:
 * uncomment `setupPostgresFixture` in `../fixture.ts`, remove `.skip`, and run
 * `pnpm test:postgres`.
 */
describe.skip('POST /auth/register (PostgreSQL)', () => {
  test.concurrent('register -> login -> me', async () => {
    const { request, teardown } = await setupPostgresFixture();
    try {
      const { input } = await registerUser(request);

      const login = await request
        .post('/auth/login')
        .send({ identifier: input.email, password: input.password })
        .expect(200);

      const me = await request.get('/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
      expect(me.body).toMatchObject({ email: input.email, status: 'ACTIVE' });
    } finally {
      await teardown();
    }
  });
});
