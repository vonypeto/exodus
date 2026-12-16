export const SERVICE_NAME = 'account';
export const DEFAULT_PORT = 3001;

/** Read-model database connection (the event store has its own keys, see `arqueMongoOptions`). */
export const AccountConfigKeys = {
  MongoUri: 'ACCOUNT_MONGODB_URI',
  PostgresUri: 'ACCOUNT_POSTGRES_URI',
} as const;
