import { ConfigService } from '@exodus/config';
import { ArqueModule } from '@exodus/nestjs-arque-module';
import { arqueMongoOptions /* , arquePostgresOptions */ } from '@exodus/nestjs-infra';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';

/**
 * Persistence components shared by every mode (app, async, projection).
 * MongoDB is active; uncomment the PostgreSQL lines (and the repository
 * provider in `features/account/account.module.ts`) to switch.
 */
export const AccountPersistenceModules = [
  // --- Read model ------------------------------------------------------------
  MongoDatabaseModule.forRoot({ uriConfigKey: 'ACCOUNT_MONGODB_URI' }),
  // PostgresDatabaseModule.forRoot({ uriConfigKey: 'ACCOUNT_POSTGRES_URI' }),

  // --- Event store (Arque) ---------------------------------------------------
  ArqueModule.forRootAsync({ useFactory: arqueMongoOptions, inject: [ConfigService] }),
  // ArqueModule.forRootAsync({ useFactory: arquePostgresOptions, inject: [ConfigService] }),
];
