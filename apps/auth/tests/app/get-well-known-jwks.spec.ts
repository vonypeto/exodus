import '../setup';
import { setupFixture } from './fixture';

describe('GET /.well-known/jwks.json', () => {
  test.concurrent('publishes only the ES256 public key', async () => {
    const { request, teardown } = await setupFixture();
    try {
      const response = await request.get('/.well-known/jwks.json').expect(200);

      expect(response.body.keys).toHaveLength(1);
      expect(response.body.keys[0]).toMatchObject({
        kty: 'EC',
        crv: 'P-256',
        alg: 'ES256',
        use: 'sig',
      });
      expect(response.body.keys[0]).not.toHaveProperty('d');
    } finally {
      await teardown();
    }
  });
});
