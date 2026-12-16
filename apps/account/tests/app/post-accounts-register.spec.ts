import '../setup';
import { AccountAsyncEventType, AsyncEventContexts } from '@exodus/common';
import { generateRegisterMemberInput } from '../helpers/generate-account';
import { setupFixture } from './fixture';

describe('POST /accounts/register', () => {
  test.concurrent('creates the member and dispatches AccountCreated to the account service', async () => {
    const { request, dispatch, teardown } = await setupFixture();
    try {
      const input = generateRegisterMemberInput();

      const response = await request.post('/accounts/register').send(input).expect(201);

      expect(response.body).toMatchObject({ email: input.email, username: input.username, status: 'ACTIVE' });
      expect(JSON.stringify(response.body)).not.toMatch(/password/i);
      expect(dispatch).toHaveBeenCalledWith(
        [AsyncEventContexts.Account],
        expect.objectContaining({ type: AccountAsyncEventType.Created }),
        expect.anything()
      );
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects a taken email (any case) with 409 IDENTITY_TAKEN', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const input = generateRegisterMemberInput();
      await request.post('/accounts/register').send(input).expect(201);

      const response = await request
        .post('/accounts/register')
        .send(generateRegisterMemberInput({ email: input.email.toUpperCase() }))
        .expect(409);

      expect(response.body.error.code).toBe('IDENTITY_TAKEN');
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects self-assigned roles with 400', async () => {
    const { request, teardown } = await setupFixture();
    try {
      await request
        .post('/accounts/register')
        .send({ ...generateRegisterMemberInput(), roles: ['ADMIN'] })
        .expect(400);
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects invalid input with 400', async () => {
    const { request, teardown } = await setupFixture();
    try {
      await request.post('/accounts/register').send({ email: 'x', username: 'a', password: 'short' }).expect(400);
    } finally {
      await teardown();
    }
  });

  test.concurrent('still returns 201 when the AccountCreated side effect cannot be dispatched', async () => {
    const { request, dispatch, teardown } = await setupFixture();
    try {
      dispatch.mockRejectedValueOnce(new Error('kafka unavailable'));

      await request.post('/accounts/register').send(generateRegisterMemberInput()).expect(201);
    } finally {
      await teardown();
    }
  });
});
