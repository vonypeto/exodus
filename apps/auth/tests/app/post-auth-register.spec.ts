import '../setup';
import { AsyncEventContexts, AuthAsyncEventType } from '@exodus/common';
import { generateRegisterInput } from '../helpers/generate-register-input';
import { registerUser } from '../helpers/register-user';
import { setupFixture } from './fixture';

const ACCESS_TOKEN_TTL_SECONDS = 900;

describe('POST /auth/register', () => {
  test.concurrent('creates the credential, returns a token pair and dispatches MemberRegistered to the account service', async () => {
    const { request, dispatch, teardown } = await setupFixture();
    try {
      const { input, tokens } = await registerUser(request);

      expect(tokens).toMatchObject({ tokenType: 'Bearer', expiresIn: ACCESS_TOKEN_TTL_SECONDS });
      expect(dispatch).toHaveBeenCalledWith(
        [AsyncEventContexts.Account],
        expect.objectContaining({
          type: AuthAsyncEventType.MemberRegistered,
          payload: expect.objectContaining({
            email: input.email.toLowerCase(),
            username: input.username.toLowerCase(),
          }),
        }),
        expect.anything()
      );
    } finally {
      await teardown();
    }
  });

  test.concurrent('returns 503 REGISTRATION_UNAVAILABLE and undoes the registration when the event cannot be published', async () => {
    const { request, dispatch, teardown } = await setupFixture();
    try {
      const input = generateRegisterInput();
      dispatch.mockRejectedValueOnce(new Error('kafka unavailable'));

      const response = await request.post('/auth/register').send(input).expect(503);

      expect(response.body).toEqual({
        error: {
          code: 'REGISTRATION_UNAVAILABLE',
          message: 'registration is temporarily unavailable, try again',
        },
      });
      // The identity is free again, so the user can simply retry.
      await request.post('/auth/register').send(input).expect(201);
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
