import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Connection } from 'mongoose';
import supertest from 'supertest';
import { AccountRole } from '@exodus/common';
import { ConfigService } from '@exodus/config';
import { MongoTokens } from '@exodus/mongodb-repository';
import { configureHttpApp } from '@exodus/nestjs-infra';
import { ObjectId } from '@exodus/object-id';
import { TEST_JWT_AUDIENCE, TEST_JWT_ISSUER, createTestAccessTokens, startMongoMemoryServer } from '@exodus/testing';
import { AppModule } from '../../src/apps/app/app.module';
import { ReportService } from '../../src/features/report/report.service';
import { ReportConfigKeys } from '../../src/libs/config';

/** Boots the real report `AppModule` (controller, guards, MongoDB read model) on a fresh database. */
export async function setupFixture() {
  const mongo = await startMongoMemoryServer();
  const accessTokens = await createTestAccessTokens();

  const module: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        data: {
          NODE_ENV: 'test',
          [ReportConfigKeys.MongoUri]: mongo.uri(),
          AUTH_JWKS_URL: 'http://auth.test/.well-known/jwks.json',
          AUTH_JWT_ISSUER: TEST_JWT_ISSUER,
          AUTH_JWT_AUDIENCE: TEST_JWT_AUDIENCE,
        },
      })
    )
    .overrideProvider(accessTokens.mock.type)
    .useValue(accessTokens.mock.value)
    .compile();
  const app = module.createNestApplication({ logger: process.env['TEST_LOGS'] ? undefined : false });
  configureHttpApp(app);
  await app.init();
  await module.get<Connection>(MongoTokens.Connection).syncIndexes();

  return {
    module,
    reports: module.get(ReportService),
    request: supertest(app.getHttpServer()),
    adminToken: await accessTokens.sign({ id: ObjectId.generate(), roles: [AccountRole.Admin] }),
    memberToken: await accessTokens.sign({ id: ObjectId.generate() }),
    teardown: async () => {
      await app.close();
    },
  };
}
