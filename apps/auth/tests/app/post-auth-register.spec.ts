import '../setup';
import { generateRegisterInput } from '../helpers/generate-register-input';
import { registerUser } from '../helpers/register-user';
import { setupFixture } from './fixture';

const ACCESS_TOKEN_TTL_SECONDS = 900;

describe('POST /auth/register', () => {
  test.concurrent('creates the credential and the account, and returns a token pair', async () => {
    const { request, accountClient, teardown } = await setupFixture();
    try {
      const { input, tokens } = await registerUser(request);

      expect(tokens).toMatchObject({ tokenType: 'Bearer', expiresIn: ACCESS_TOKEN_TTL_SECONDS });
      expect(accountClient.created).toContainEqual(
        expect.objectContaining({ email: input.email, username: input.username })
      );
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects invalid input with 400 and field messages', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const response = await request
        .post('/auth/register')
        .send({ email: 'not-an-email', username: 'x', password: 'short' })
        .expect(400);

      expect(response.body.message).toEqual(expect.arrayContaining([expect.stringContaining('email')]));
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects a taken username with 409 IDENTITY_TAKEN', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const { input } = await registerUser(request);

      const response = await request
        .post('/auth/register')
        .send(generateRegisterInput({ username: input.username }))
        .expect(409);

      expect(response.body).toEqual({
        error: { code: 'IDENTITY_TAKEN', message: 'email or username already registered' },
      });
    } finally {
      await teardown();
    }
  });
});
