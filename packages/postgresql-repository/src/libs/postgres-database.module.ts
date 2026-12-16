import {
  DynamicModule,
  Inject,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { readFileSync } from 'fs';
import { Pool, PoolConfig } from 'pg';
import { ConfigService } from '@exodus/config';

export const PostgresTokens = {
  Pool: Symbol('PostgresPool'),
  Database: Symbol('PostgresDatabase'),
};

export type PostgresDatabaseModuleOptions = {
  /** Config key holding the connection string, e.g. `AUTH_POSTGRES_URI`. */
  uriConfigKey: string;
  /** Config key holding the pool size (default 10). */
  poolSizeConfigKey?: string;
};

const DEFAULT_POOL_SIZE = 10;

/** Builds the shared `pg` pool options for every service. */
export function postgresPoolConfig(
  config: ConfigService,
  options: PostgresDatabaseModuleOptions
): PoolConfig {
  const caPath = config.getString('POSTGRES_SSL_CA_PATH', { optional: true });
  return {
    connectionString: config.getString(options.uriConfigKey),
    max:
      config.getNumber(options.poolSizeConfigKey ?? 'POSTGRES_POOL_SIZE', {
        optional: true,
      }) ?? DEFAULT_POOL_SIZE,
    ssl: caPath
      ? { rejectUnauthorized: true, ca: readFileSync(caPath, 'utf8') }
      : undefined,
  };
}

/**
 * PostgreSQL persistence component. Import it in a service's root module and
 * register Postgres repositories with `inject: [PostgresTokens.Database]`.
 */
@Module({})
export class PostgresDatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PostgresTokens.Pool) private readonly pool: Pool) {}

  static forRoot(options: PostgresDatabaseModuleOptions): DynamicModule {
    return {
      global: true,
      module: PostgresDatabaseModule,
      providers: [
        {
          provide: PostgresTokens.Pool,
          useFactory: (config: ConfigService) =>
            new Pool(postgresPoolConfig(config, options)),
          inject: [ConfigService],
        },
        {
          provide: PostgresTokens.Database,
          useFactory: (pool: Pool) => drizzle(pool),
          inject: [PostgresTokens.Pool],
        },
      ],
      exports: [PostgresTokens.Pool, PostgresTokens.Database],
    };
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
