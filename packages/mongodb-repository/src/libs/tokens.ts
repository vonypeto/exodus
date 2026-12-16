import { getConnectionToken } from '@nestjs/mongoose';

/**
 * Dependency-injection tokens provided by `MongoDatabaseModule`.
 * Mirrors `PostgresTokens`, so feature modules wire both drivers the same way:
 * `inject: [MongoTokens.Connection]` vs `inject: [PostgresTokens.Database]`.
 */
export const MongoTokens = {
  Connection: getConnectionToken(),
};
