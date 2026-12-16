export const SERVICE_NAME = 'auth';
export const DEFAULT_PORT = 3002;

/** Credentials and sessions database connection. */
export const AuthConfigKeys = {
  MongoUri: 'AUTH_MONGODB_URI',
  PostgresUri: 'AUTH_POSTGRES_URI',
} as const;
