import type { Connection } from 'mongoose';

export type Driver = 'mongo' | 'postgres';

/** Minimal SQL client shape (a `pg` Pool satisfies it; so does a PGlite adapter in tests). */
export type SqlClient = {
  query(sql: string, params?: unknown[]): Promise<unknown>;
};

/**
 * Passed to every migration. Connections are opened lazily from environment
 * variables (like Opexa's migrations) and closed by the runner afterwards.
 */
export type MigrationContext = {
  mongo(uriEnvKey: string): Promise<Connection>;
  postgres(uriEnvKey: string): Promise<SqlClient>;
  log(message: string): void;
};

/** Shape of a migration file: `<unix-timestamp>-<kebab-name>.ts`. */
export type MigrationModule = {
  description?: string;
  up(context: MigrationContext): Promise<void>;
  down(context: MigrationContext): Promise<void>;
};

/** Records which migrations ran, in the target database itself. */
export interface MigrationStore {
  /** Prevents two runners from migrating at the same time. */
  lock(): Promise<void>;
  unlock(): Promise<void>;
  applied(): Promise<string[]>;
  markApplied(name: string): Promise<void>;
  markReverted(name: string): Promise<void>;
  close(): Promise<void>;
}
