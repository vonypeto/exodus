import '../setup';
import { generateSignedInUser } from '../helpers/generate-signed-in-user';
import { TEST_MAX_LOGIN_ATTEMPTS, setupFixture } from './fixture';

describe('POST /auth/login', () => {
  test.concurrent(
    'accepts the email or the username as identifier',
    async () => {
      const fixture = await setupFixture();
      const { request, teardown } = fixture;
      try {
        const { input } = await generateSignedInUser(fixture);

        for (const identifier of [input.email, input.username]) {
          const response = await request
            .post('/auth/login')
            .send({ identifier, password: input.password })
            .expect(200);
          expect(response.body.tokenType).toBe('Bearer');
        }
      } finally {
        await teardown();
      }
    }
  );

  test.concurrent(
    'rejects a wrong password with 401 INVALID_CREDENTIALS',
    async () => {
      const fixture = await setupFixture();
      const { request, teardown } = fixture;
      try {
        const { input } = await generateSignedInUser(fixture);

        const response = await request
          .post('/auth/login')
          .send({
            identifier: input.username,
            password: `${input.password}-wrong`,
          })
          .expect(401);

        expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
      } finally {
        await teardown();
      }
    }
  );

  test.concurrent(
    'throttles repeated failures with 429 and Retry-After',
    async () => {
      const fixture = await setupFixture();
      const { request, teardown } = fixture;
      try {
        const { input } = await generateSignedInUser(fixture);
        const wrong = {
          identifier: input.username,
          password: 'definitely-wrong-password',
        };

        for (let attempt = 0; attempt < TEST_MAX_LOGIN_ATTEMPTS; attempt++) {
          await request.post('/auth/login').send(wrong).expect(401);
        }
        const throttled = await request
          .post('/auth/login')
          .send(wrong)
          .expect(429);

        expect(throttled.body.error.code).toBe('TOO_MANY_ATTEMPTS');
        expect(Number(throttled.headers['retry-after'])).toBeGreaterThan(0);
      } finally {
        await teardown();
      }
    }
  );
});
