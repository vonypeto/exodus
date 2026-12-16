export const SERVICE_NAME = 'account';
export const DEFAULT_PORT = 3001;

/** Read-model database connection (the event store has its own keys, see `arqueMongoOptions`). */
export const AccountConfigKeys = {
  MongoUri: 'ACCOUNT_MONGODB_URI',
  PostgresUri: 'ACCOUNT_POSTGRES_URI',
  // Predefined backoffice admin (optional; the password is a secret).
  BootstrapAdminEmail: 'BOOTSTRAP_ADMIN_EMAIL',
  BootstrapAdminUsername: 'BOOTSTRAP_ADMIN_USERNAME',
  BootstrapAdminPassword: 'BOOTSTRAP_ADMIN_PASSWORD',
} as const;
