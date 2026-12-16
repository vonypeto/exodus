import { MongoMemoryServer } from 'mongodb-memory-server';
import path from 'path';
import { EnvMigrationContext } from '../src/libs/context';
import { MongoMigrationStore } from '../src/libs/migration-store';
import { MigrationRunner } from '../src/libs/runner';

/** Runs the real MongoDB migration files up and down against a real mongod. */
describe('MongoDB migrations', () => {
  let server: MongoMemoryServer;
  let store: MongoMigrationStore;
  let context: EnvMigrationContext;
  let runner: MigrationRunner;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    process.env['AUTH_MONGODB_URI'] = server.getUri('auth');
    process.env['ACCOUNT_MONGODB_URI'] = server.getUri('account');
    process.env['REPORT_MONGODB_URI'] = server.getUri('report');
    store = await MongoMigrationStore.connect(server.getUri('migrations'));
    context = new EnvMigrationContext(() => undefined);
    runner = new MigrationRunner(path.resolve(__dirname, '../migrations/mongo'), store, context);
  }, 120_000);

  afterAll(async () => {
    await context.close();
    await store.close();
    await server.stop();
  });

  test('up creates the indexes, records them, and is a no-op the second time', async () => {
    const applied = await runner.up();
    expect(applied.length).toBeGreaterThanOrEqual(2);
    expect(await runner.up()).toEqual([]);

    const auth = await context.mongo('AUTH_MONGODB_URI');
    const credentialIndexes = await auth.collection('credentials').indexes();
    expect(credentialIndexes).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'email_1', unique: true })])
    );
    const sessionIndexes = await auth.collection('sessions').indexes();
    expect(sessionIndexes).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'expiresAt_1', expireAfterSeconds: 0 })])
    );
  });

  test('down reverts the latest migration', async () => {
    const { applied } = await runner.status();
    const reverted = await runner.down();

    expect(reverted).toBe(applied.at(-1));
    expect((await runner.status()).pending).toEqual([reverted]);
  });
});
