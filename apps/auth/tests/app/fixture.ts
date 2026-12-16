import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Connection } from 'mongoose';
import supertest from 'supertest';
import { ConfigService } from '@exodus/config';
import { MongoTokens } from '@exodus/mongodb-repository';
import { configureHttpApp } from '@exodus/nestjs-infra';
import { ProviderMock, redisMocks, startMongoMemoryServer } from '@exodus/testing';
import { AppModule } from '../../src/apps/app/app.module';
import type { AccountClient, CreateAccountRequest } from '../../src/features/account-client/account-client';
import { AuthTokens } from '../../src/features/auth/libs/tokens';
import { InMemoryLoginThrottler } from '../../src/features/login-throttle/login-throttler';
import { PasswordHasher } from '../../src/features/password/password-hasher';
import { AuthConfigKeys } from '../../src/libs/config';
// --- PostgreSQL (uncomment with `setupPostgresFixture` below) -------------
// import { PGlite } from '@electric-sql/pglite';
// import { drizzle } from 'drizzle-orm/pglite';
// import { CredentialPostgresRepositoryFactory } from '../../src/features/credential/repositories/postgresql/credential.postgresql.repository';
// import { SessionPostgresRepositoryFactory } from '../../src/features/session/repositories/postgresql/session.postgresql.repository';
// import * as createAuthTables from '../../../migration/migrations/postgres/1797388800-create-auth-tables';
// import * as byteOrderTextColumns from '../../../migration/migrations/postgres/1797388920-byte-order-text-columns';

/** Records calls instead of reaching a real account service. */
export class FakeAccountClient implements AccountClient {
  readonly created: CreateAccountRequest[] = [];
  async createMemberAccount(request: CreateAccountRequest) {
    this.created.push(request);
  }
}

/** Failed logins allowed per identifier before 429 (kept low for fast tests). */
export const TEST_MAX_LOGIN_ATTEMPTS = 3;
const THROTTLE_WINDOW_SECONDS = 60;
/** Cheap scrypt parameters: the hashing logic is unit-tested separately. */
const TEST_SCRYPT_PARAMS = { N: 2 ** 10, r: 8, p: 1 };

/**
 * Boots the real auth `AppModule` (controllers, guards, pipes, global filter,
 * services, MongoDB repositories) on a fresh database. Only external systems are
 * replaced: the account service, Redis (throttling, locks) and the cost of hashing.
 */
export async function setupFixture(opts?: { mocks?: ProviderMock[] }) {
  const mongo = await startMongoMemoryServer();
  const accountClient = new FakeAccountClient();

  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        data: {
          NODE_ENV: 'test',
          [AuthConfigKeys.MongoUri]: mongo.uri(),
          AUTH_JWT_ISSUER: 'exodus-auth',
          AUTH_JWT_AUDIENCE: 'exodus',
          ACCOUNT_SERVICE_URL: 'http://account.test',
          INTERNAL_API_KEY: 'test-internal-key',
          REDIS_ENDPOINT: 'redis://localhost:6399',
          REDLOCK_REDIS_ENDPOINTS: 'redis://localhost:6399',
        },
      })
    )
    .overrideProvider(AuthTokens.AccountClient)
    .useValue(accountClient)
    .overrideProvider(AuthTokens.LoginThrottler)
    .useValue(
      new InMemoryLoginThrottler({ maxAttempts: TEST_MAX_LOGIN_ATTEMPTS, windowSeconds: THROTTLE_WINDOW_SECONDS })
    )
    .overrideProvider(AuthTokens.PasswordHasher)
    .useValue(new PasswordHasher(TEST_SCRYPT_PARAMS));

  for (const { type, value } of [...redisMocks(), ...(opts?.mocks ?? [])]) {
    builder = builder.overrideProvider(type).useValue(value);
  }

  const module: TestingModule = await builder.compile();
  // `TEST_LOGS=1 pnpm test …` shows the application logs (e.g. the cause of a 4xx/5xx).
  const app = module.createNestApplication({ logger: process.env['TEST_LOGS'] ? undefined : false });
  configureHttpApp(app);
  await app.init();
  // Unique indexes (email, username) must exist before duplicate-key tests.
  await module.get<Connection>(MongoTokens.Connection).syncIndexes();

  return {
    module,
    request: supertest(app.getHttpServer()),
    accountClient,
    teardown: async () => {
      await app.close();
    },
  };
}

export type Fixture = Awaited<ReturnType<typeof setupFixture>>;

/**
 * PostgreSQL: uncomment the imports above and this body, then remove the
 * `.skip` in `tests/app/postgres/*.spec.ts`. Run with `pnpm test:postgres`
 * (PGlite loads WebAssembly through a dynamic import). The tables come from
 * the production migration files, so this also proves migrations and the
 * Drizzle schema agree.
 */
export async function setupPostgresFixture(): Promise<Fixture> {
  // const client = new PGlite();
  // // Migrations span services; this auth-only database ignores the account database's statements.
  // const context = {
  //   postgres: async (uriKey: string) => ({
  //     query: (sql: string) => (uriKey === 'AUTH_POSTGRES_URI' ? client.exec(sql) : Promise.resolve([])),
  //   }),
  //   log: () => undefined,
  // } as never;
  // await createAuthTables.up(context);
  // await byteOrderTextColumns.up(context);
  // const db = drizzle(client);
  //
  // const fixture = await setupFixture({
  //   mocks: [
  //     { type: AuthTokens.CredentialRepository, value: CredentialPostgresRepositoryFactory(db) },
  //     { type: AuthTokens.SessionRepository, value: SessionPostgresRepositoryFactory(db) },
  //   ],
  // });
  // return { ...fixture, teardown: async () => { await fixture.teardown(); await client.close(); } };
  throw new Error('PostgreSQL fixture is commented out: see setupPostgresFixture in tests/app/fixture.ts');
}
