import '../../setup';
import { generateSignedInUser } from '../../helpers/generate-signed-in-user';
import { setupPostgresFixture } from '../fixture';

/**
 * Same flow on PostgreSQL. Skipped while MongoDB is the active database:
 * uncomment `setupPostgresFixture` in `../fixture.ts`, remove `.skip`, and run
 * `pnpm test:postgres`.
 */
describe.skip('POST /auth/login (PostgreSQL)', () => {
  test.concurrent('projected credential -> login -> me -> refresh', async () => {
    const fixture = await setupPostgresFixture();
    const { request, teardown } = fixture;
    try {
      const { input, tokens } = await generateSignedInUser(fixture);

      const me = await request.get('/auth/me').set('Authorization', `Bearer ${tokens.accessToken}`).expect(200);
      expect(me.body).toMatchObject({ email: input.email.toLowerCase(), status: 'ACTIVE' });

      await request.post('/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(200);
    } finally {
      await teardown();
    }
  });
});
