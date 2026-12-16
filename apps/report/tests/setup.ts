/**
 * Shared test setup: every spec starts with `import '../setup'`.
 * Integration specs share one in-memory MongoDB per file; each fixture uses its
 * own random database, so `test.concurrent` tests never see each other's data.
 */
import 'reflect-metadata';
import { shutdownAllMongoMemoryServers } from '@exodus/testing';

process.env['NODE_ENV'] = 'test';

jest.retryTimes(Number(process.env['TEST_RETRIES'] ?? 2), { logErrorsBeforeRetry: true });

afterAll(async () => {
  await shutdownAllMongoMemoryServers();
});
