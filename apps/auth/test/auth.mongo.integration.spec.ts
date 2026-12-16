import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection } from 'mongoose';
import request from 'supertest';
import { MongoDatabaseModule } from '@exodus/mongodb-repository';
import { FakeAccountClient, createAuthTestApp } from './auth-test.fixture';

/**
 * Integration test: HTTP -> controllers -> guards -> AuthService -> MongoDB.
 * Uses a real mongod (mongodb-memory-server); no Docker required.
 */
describe('Auth API (MongoDB)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let accountClient: FakeAccountClient;
  const user = { email: 'ada@example.com', username: 'ada', password: 'correct horse battery staple' };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    ({ app, accountClient } = await createAuthTestApp({
      config: { AUTH_MONGODB_URI: mongo.getUri('auth') },
      persistence: [MongoDatabaseModule.forRoot({ uriConfigKey: 'AUTH_MONGODB_URI' })],
    }));
    await app.get<Connection>(getConnectionToken()).syncIndexes();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const http = () => request(app.getHttpServer());

  test('GET /health is public', async () => {
    await http().get('/health').expect(200, { status: 'ok' });
  });

  test('POST /auth/register validates input', async () => {
    const response = await http()
      .post('/auth/register')
      .send({ email: 'not-an-email', username: 'x', password: 'short' })
      .expect(400);
    expect(response.body.message).toEqual(expect.arrayContaining([expect.stringContaining('email')]));
  });

  test('register -> me -> refresh -> reuse detection -> logout', async () => {
    const registered = await http().post('/auth/register').send(user).expect(201);
    expect(registered.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    expect(accountClient.created).toHaveLength(1);

    const me = await http()
      .get('/auth/me')
      .set('Authorization', `Bearer ${registered.body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ email: user.email, username: user.username, status: 'ACTIVE' });
    expect(me.body).not.toHaveProperty('passwordHash');

    const refreshed = await http()
      .post('/auth/refresh')
      .send({ refreshToken: registered.body.refreshToken })
      .expect(200);

    // Re-using the rotated token is treated as theft: the whole family is revoked.
    await http().post('/auth/refresh').send({ refreshToken: registered.body.refreshToken }).expect(401);
    await http().post('/auth/refresh').send({ refreshToken: refreshed.body.refreshToken }).expect(401);

    const login = await http()
      .post('/auth/login')
      .send({ identifier: user.username, password: user.password })
      .expect(200);
    await http()
      .post('/auth/logout')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(204);
    await http().post('/auth/refresh').send({ refreshToken: login.body.refreshToken }).expect(401);
  });

  test('duplicate registration returns 409', async () => {
    await http()
      .post('/auth/register')
      .send({ ...user, email: 'other@example.com' })
      .expect(409);
  });

  test('protected routes reject missing tokens and refresh tokens used as access tokens', async () => {
    await http().get('/auth/me').expect(401);

    const login = await http()
      .post('/auth/login')
      .send({ identifier: user.email, password: user.password })
      .expect(200);
    await http()
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.refreshToken}`)
      .expect(401);
  });

  test('repeated wrong passwords are throttled with 429 + Retry-After', async () => {
    const wrong = { identifier: 'ada', password: 'definitely-wrong-password' };
    for (let attempt = 0; attempt < 3; attempt++) {
      await http().post('/auth/login').send(wrong).expect(401);
    }
    const throttled = await http().post('/auth/login').send(wrong).expect(429);
    expect(Number(throttled.headers['retry-after'])).toBeGreaterThan(0);
  });

  test('GET /.well-known/jwks.json publishes the ES256 public key', async () => {
    const response = await http().get('/.well-known/jwks.json').expect(200);
    expect(response.body.keys).toHaveLength(1);
    expect(response.body.keys[0]).toMatchObject({ kty: 'EC', crv: 'P-256', alg: 'ES256', use: 'sig' });
    expect(response.body.keys[0]).not.toHaveProperty('d');
  });
});
