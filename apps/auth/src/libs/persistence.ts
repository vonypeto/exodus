import { MongoDatabaseModule } from '@exodus/mongodb-repository';
// import { PostgresDatabaseModule } from '@exodus/postgresql-repository';

/**
 * Persistence components for the auth service. MongoDB is active; uncomment
 * PostgreSQL (and the repository providers in `features/auth/auth.module.ts`)
 * to switch. Tables are created by `apps/migration` (postgres folder).
 */
export const AuthPersistenceModules = [
  MongoDatabaseModule.forRoot({ uriConfigKey: 'AUTH_MONGODB_URI' }),
  // PostgresDatabaseModule.forRoot({ uriConfigKey: 'AUTH_POSTGRES_URI' }),
];
