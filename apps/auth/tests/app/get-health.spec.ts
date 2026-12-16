import '../setup';
import { setupFixture } from './fixture';

describe('GET /health', () => {
  test.concurrent('is public and reports ok', async () => {
    const { request, teardown } = await setupFixture();
    try {
      await request.get('/health').expect(200, { status: 'ok' });
    } finally {
      await teardown();
    }
  });
});
