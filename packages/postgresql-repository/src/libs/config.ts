import { readFileSync } from 'fs';
import type { PoolConfig } from 'pg';
import { ConfigService } from '@exodus/config';

export type PostgresDatabaseModuleOptions = {
  /** Config key holding the connection string, e.g. `AUTH_POSTGRES_URI`. */
  uriConfigKey: string;
  /** Config key holding the pool size (default {@link DEFAULT_POSTGRES_POOL_SIZE}). */
  poolSizeConfigKey?: string;
};

export const DEFAULT_POSTGRES_POOL_SIZE = 10;
/** Same budget as MongoDB's `maxTimeMS`: one bad query cannot hold a pooled connection forever. */
export const DEFAULT_POSTGRES_STATEMENT_TIMEOUT_MS = 10_000;
export const POSTGRES_POOL_SIZE_CONFIG_KEY = 'POSTGRES_POOL_SIZE';
export const POSTGRES_STATEMENT_TIMEOUT_CONFIG_KEY = 'POSTGRES_STATEMENT_TIMEOUT_MS';
export const POSTGRES_SSL_CA_PATH_CONFIG_KEY = 'POSTGRES_SSL_CA_PATH';

/**
 * An empty or malformed value must not silently disable the limit
 * (`statement_timeout: 0` or `NaN` means "no timeout" to `pg`).
 */
export function positiveIntegerOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Builds the shared `pg` pool options for every service. */
export function postgresPoolConfig(
  config: ConfigService,
  options: PostgresDatabaseModuleOptions
): PoolConfig {
  const caPath = config.getString(POSTGRES_SSL_CA_PATH_CONFIG_KEY, { optional: true });
  return {
    connectionString: config.getString(options.uriConfigKey),
    max:
      config.getPositiveInteger(options.poolSizeConfigKey ?? POSTGRES_POOL_SIZE_CONFIG_KEY, {
        optional: true,
      }) ?? DEFAULT_POSTGRES_POOL_SIZE,
    // Server-side limit per statement (sent as a session parameter on connect).
    statement_timeout: positiveIntegerOr(
      config.getNumber(POSTGRES_STATEMENT_TIMEOUT_CONFIG_KEY, { optional: true }),
      DEFAULT_POSTGRES_STATEMENT_TIMEOUT_MS
    ),
    ssl: caPath ? { rejectUnauthorized: true, ca: readFileSync(caPath, 'utf8') } : undefined,
  };
}
