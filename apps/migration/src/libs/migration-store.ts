import { Connection, createConnection } from 'mongoose';
import { Client } from 'pg';
import { MigrationStore } from './types';

const LOCK_ID = '__lock__';
/** Arbitrary constant for `pg_advisory_lock` (one lock per database). */
const PG_ADVISORY_LOCK_KEY = 72_301;

/** `_migrations` collection: `{ _id: <file name>, appliedAt }`. */
export class MongoMigrationStore implements MigrationStore {
  private constructor(private readonly connection: Connection) {}

  static async connect(uri: string) {
    return new MongoMigrationStore(await createConnection(uri).asPromise());
  }

  private get collection() {
    return this.connection.collection<{ _id: string; appliedAt: Date }>('_migrations');
  }

  async lock() {
    try {
      await this.collection.insertOne({ _id: LOCK_ID, appliedAt: new Date() });
    } catch {
      throw new Error(`migrations are locked (delete _migrations/${LOCK_ID} if a run crashed)`);
    }
  }

  async unlock() {
    await this.collection.deleteOne({ _id: LOCK_ID });
  }

  async applied() {
    const docs = await this.collection
      .find({ _id: { $ne: LOCK_ID } })
      .sort({ _id: 1 })
      .toArray();
    return docs.map((doc) => doc._id);
  }

  async markApplied(name: string) {
    await this.collection.insertOne({ _id: name, appliedAt: new Date() });
  }

  async markReverted(name: string) {
    await this.collection.deleteOne({ _id: name });
  }

  async close() {
    await this.connection.close();
  }
}

/**
 * `_migrations` table + advisory lock. One dedicated connection for the whole run: the advisory
 * lock is held by the session, so a pool could close it while idle or unlock on another session.
 */
export class PostgresMigrationStore implements MigrationStore {
  private constructor(private readonly client: Client) {}

  static async connect(uri: string) {
    const client = new Client({ connectionString: uri });
    await client.connect();
    await client.query(
      `CREATE TABLE IF NOT EXISTS _migrations (
         name text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`
    );
    return new PostgresMigrationStore(client);
  }

  async lock() {
    const { rows } = await this.client.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock($1) AS locked',
      [PG_ADVISORY_LOCK_KEY]
    );
    if (!rows[0]?.locked) throw new Error('migrations are locked by another runner');
  }

  async unlock() {
    await this.client.query('SELECT pg_advisory_unlock($1)', [PG_ADVISORY_LOCK_KEY]);
  }

  async applied() {
    const { rows } = await this.client.query<{ name: string }>(
      'SELECT name FROM _migrations ORDER BY name'
    );
    return rows.map((row) => row.name);
  }

  async markApplied(name: string) {
    await this.client.query('INSERT INTO _migrations (name) VALUES ($1)', [name]);
  }

  async markReverted(name: string) {
    await this.client.query('DELETE FROM _migrations WHERE name = $1', [name]);
  }

  async close() {
    await this.client.end();
  }
}
