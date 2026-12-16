import '../setup';
import { AccountRole } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { generateRegisterMemberInput } from '../helpers/generate-account';
import { setupFixture } from './fixture';

describe('POST /accounts', () => {
  test.concurrent('an admin creates a member with roles', async () => {
    const { request, signAccessToken, teardown } = await setupFixture();
    try {
      const adminToken = await signAccessToken({ id: ObjectId.generate(), roles: [AccountRole.Admin] });
      const input = { ...generateRegisterMemberInput(), roles: [AccountRole.Member, AccountRole.Admin] };

      const response = await request
        .post('/accounts')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(input)
        .expect(201);

      expect(response.body).toMatchObject({ email: input.email, roles: input.roles });
    } finally {
      await teardown();
    }
  });

  test.concurrent('a member is forbidden and an anonymous caller is unauthorized', async () => {
    const { request, signAccessToken, teardown } = await setupFixture();
    try {
      const memberToken = await signAccessToken({ id: ObjectId.generate() });

      await request.post('/accounts').set('Authorization', `Bearer ${memberToken}`).send(generateRegisterMemberInput()).expect(403);
      await request.post('/accounts').send(generateRegisterMemberInput()).expect(401);
    } finally {
      await teardown();
    }
  });
});
