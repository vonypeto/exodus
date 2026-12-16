import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@exodus/config';
import { asyncEventConsumerMocks, startMongoMemoryServer } from '@exodus/testing';
import { AuditAsyncEventService } from '../../src/apps/async-event/audit-async-event.service';
import { ReportAsyncEventModule } from '../../src/apps/async-event/async-event.module';
import { ReportService } from '../../src/features/report/report.service';
import { ReportConfigKeys } from '../../src/libs/config';

/** Boots the real `ReportAsyncEventModule`; specs call the consumer directly, as Kafka would. */
export async function setupFixture() {
  const mongo = await startMongoMemoryServer();
  let builder = Test.createTestingModule({ imports: [ReportAsyncEventModule] })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        data: {
          NODE_ENV: 'test',
          KAFKA_BROKERS: 'localhost:19092',
          REDIS_ENDPOINT: 'localhost:6399',
          [ReportConfigKeys.MongoUri]: mongo.uri(),
        },
      })
    );
  for (const { type, value } of asyncEventConsumerMocks()) {
    builder = builder.overrideProvider(type).useValue(value);
  }

  const module: TestingModule = await builder.compile();
  const app = module.createNestApplication({ logger: process.env['TEST_LOGS'] ? undefined : false });
  await app.init();

  return {
    consumer: module.get(AuditAsyncEventService),
    reports: module.get(ReportService),
    teardown: async () => {
      await app.close();
    },
  };
}
