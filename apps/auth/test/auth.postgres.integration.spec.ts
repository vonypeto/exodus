/**
 * Integration test on PostgreSQL — skipped while MongoDB is the active database.
 *
 * To enable:
 *   1. uncomment the imports and the fixture body below;
 *   2. change `describe.skip` to `describe`;
 *   3. run with `NODE_OPTIONS=--experimental-vm-modules` (`pnpm test:postgres`),
 *      because PGlite loads WebAssembly with a dynamic import.
 *
 * The fixture builds the tables with the same migration files production uses,
 * so this test also proves the migrations and the Drizzle schema agree.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
// import { Module } from '@nestjs/common';
// import { PGlite } from '@electric-sql/pglite';
// import { drizzle } from 'drizzle-orm/pglite';
// import { PostgresTokens } from '@exodus/postgresql-repository';
// import { AuthTokens } from '../src/features/auth/libs/tokens';
// import { CredentialPostgresRepositoryFactory } from '../src/features/credential/repositories/postgresql/credential.postgresql.repository';
// import { SessionPostgresRepositoryFactory } from '../src/features/session/repositories/postgresql/session.postgresql.repository';
// import * as createAuthTables from '../../migration/migrations/postgres/1797388800-create-auth-tables';
import { createAuthTestApp } from './auth-test.fixture';

async function setupPostgresApp(): Promise<{ app: INestApplication; teardown: () => Promise<void> }> {
  // const client = new PGlite();
  // await createAuthTables.up({ postgres: async () => ({ query: (sql: string) => client.exec(sql) }) } as never);
  // const db = drizzle(client);
  //
  // @Module({
  //   providers: [{ provide: PostgresTokens.Database, useValue: db }],
  //   exports: [PostgresTokens.Database],
  // })
  // class PGliteDatabaseModule {}
  //
  // const { app } = await createAuthTestApp({
  //   config: {},
  //   persistence: [PGliteDatabaseModule],
  //   overrides: [
  //     { token: AuthTokens.CredentialRepository, value: CredentialPostgresRepositoryFactory(db) },
  //     { token: AuthTokens.SessionRepository, value: SessionPostgresRepositoryFactory(db) },
  //   ],
  // });
  // return { app, teardown: async () => { await app.close(); await client.close(); } };
  void createAuthTestApp;
  throw new Error('PostgreSQL fixture is commented out; see the header of this file');
}

describe.skip('Auth API (PostgreSQL)', () => {
  let app: INestApplication;
  let teardown: () => Promise<void>;
  const user = { email: 'ada@example.com', username: 'ada', password: 'correct horse battery staple' };

  beforeAll(async () => {
    ({ app, teardown } = await setupPostgresApp());
  }, 120_000);

  afterAll(() => teardown?.());

  test('register -> login -> me', async () => {
    const http = request(app.getHttpServer());
    await http.post('/auth/register').send(user).expect(201);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: user.email, password: user.password })
      .expect(200);

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ email: user.email, status: 'ACTIVE' });
  });
});
