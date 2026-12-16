import { Connection, createConnection } from 'mongoose';
import { Pool } from 'pg';
import { MigrationContext, SqlClient } from './types';

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`missing environment variable: ${key}`);
  return value;
}

/** Lazily opens (and later closes) the connections migrations ask for. */
export class EnvMigrationContext implements MigrationContext {
  private readonly mongoConnections = new Map<string, Promise<Connection>>();
  private readonly postgresPools = new Map<string, Pool>();

  constructor(private readonly logger: (message: string) => void = console.log) {}

  mongo(uriEnvKey: string): Promise<Connection> {
    if (!this.mongoConnections.has(uriEnvKey)) {
      this.mongoConnections.set(uriEnvKey, createConnection(requireEnv(uriEnvKey)).asPromise());
    }
    return this.mongoConnections.get(uriEnvKey) as Promise<Connection>;
  }

  async postgres(uriEnvKey: string): Promise<SqlClient> {
    if (!this.postgresPools.has(uriEnvKey)) {
      this.postgresPools.set(uriEnvKey, new Pool({ connectionString: requireEnv(uriEnvKey), max: 2 }));
    }
    return this.postgresPools.get(uriEnvKey) as Pool;
  }

  log(message: string) {
    this.logger(message);
  }

  async close() {
    await Promise.all([
      ...[...this.mongoConnections.values()].map(async (connection) => (await connection).close()),
      ...[...this.postgresPools.values()].map((pool) => pool.end()),
    ]);
  }
}
