import { randomBytes } from 'crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

/**
 * One in-memory MongoDB replica set per Jest worker.
 * A replica set, not a standalone server, because the Arque event store uses
 * transactions. Fixtures isolate tests with a random database name each.
 */
let starting: Promise<MongoMemoryReplSet> | undefined;

export type MongoMemoryServer = {
  /** Connection string for a fresh, randomly named database. */
  uri(): string;
};

export async function startMongoMemoryServer(options: { count?: number } = {}): Promise<MongoMemoryServer> {
  starting ??= MongoMemoryReplSet.create({ replSet: { count: options.count ?? 1 } });
  const replSet = await starting;
  return { uri: () => replSet.getUri(randomDatabaseName()) };
}

/** Call from `tests/setup.ts` `afterAll` so no mongod outlives the test file. */
export async function shutdownAllMongoMemoryServers(): Promise<void> {
  const current = starting;
  starting = undefined;
  if (current) await (await current).stop();
}

export function randomDatabaseName(): string {
  return `test_${randomBytes(6).toString('hex')}`;
}
