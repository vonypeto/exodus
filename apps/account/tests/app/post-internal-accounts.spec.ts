import '../setup';
import { AccountAsyncEventType } from '@exodus/common';
import { INTERNAL_API_KEY_HEADER } from '@exodus/auth-guard';
import { generateCreateAccountInput } from '../helpers/generate-account';
import { TEST_INTERNAL_API_KEY, setupFixture } from './fixture';

describe('POST /internal/accounts', () => {
  test.concurrent('creates the account and dispatches AccountCreated once', async () => {
    const { request, dispatch, teardown } = await setupFixture();
    try {
      const input = generateCreateAccountInput();

      const response = await request
        .post('/internal/accounts')
        .set(INTERNAL_API_KEY_HEADER, TEST_INTERNAL_API_KEY)
        .send(input)
        .expect(201);

      expect(response.body).toMatchObject({ id: input.id, email: input.email, status: 'ACTIVE' });
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(dispatch).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ type: AccountAsyncEventType.Created }),
        expect.anything()
      );
    } finally {
      await teardown();
    }
  });

  test.concurrent('a retry with the same id returns the account without dispatching again', async () => {
    const { request, dispatch, teardown } = await setupFixture();
    try {
      const input = generateCreateAccountInput();
      const create = () =>
        request.post('/internal/accounts').set(INTERNAL_API_KEY_HEADER, TEST_INTERNAL_API_KEY).send(input);

      await create().expect(201);
      await create().expect(201);

      expect(dispatch).toHaveBeenCalledTimes(1);
    } finally {
      await teardown();
    }
  });

  test.concurrent('the same id with a different identity is a 409', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const input = generateCreateAccountInput();
      await request.post('/internal/accounts').set(INTERNAL_API_KEY_HEADER, TEST_INTERNAL_API_KEY).send(input).expect(201);

      const response = await request
        .post('/internal/accounts')
        .set(INTERNAL_API_KEY_HEADER, TEST_INTERNAL_API_KEY)
        .send({ ...input, email: `other.${input.email}` })
        .expect(409);

      expect(response.body.error.code).toBe('ACCOUNT_ALREADY_EXISTS');
    } finally {
      await teardown();
    }
  });

  test.concurrent('rejects a missing or wrong internal API key', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const input = generateCreateAccountInput();
      await request.post('/internal/accounts').send(input).expect(401);
      await request.post('/internal/accounts').set(INTERNAL_API_KEY_HEADER, 'wrong').send(input).expect(401);
    } finally {
      await teardown();
    }
  });
});
