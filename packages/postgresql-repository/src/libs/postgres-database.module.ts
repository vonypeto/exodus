import {
  DynamicModule,
  Inject,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { ConfigService } from '@exodus/config';
import { PostgresDatabaseModuleOptions, postgresPoolConfig } from './config';
import { PostgresTokens } from './tokens';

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
          useFactory: (config: ConfigService) => new Pool(postgresPoolConfig(config, options)),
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
