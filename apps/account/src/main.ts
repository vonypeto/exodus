import 'reflect-metadata';
import { Type } from '@nestjs/common';
import { Logger } from '@exodus/logger';
import {
  ServiceMode,
  httpPort,
  startApplicationContext,
  startHttpApp,
  writeHealthFile,
} from '@exodus/nestjs-infra';
import { AccountProjectionModule } from './apps/account-projection/account-projection.module';
import { AppModule } from './apps/app/app.module';
import { AccountAsyncEventModule } from './apps/async-event/async-event.module';
import { DEFAULT_PORT, SERVICE_NAME } from './libs/config';
import { options } from './program';

const logger = new Logger([SERVICE_NAME]);

/** Projection id (`--projections <id>`) → module. Add new projections here. */
const PROJECTIONS: Record<string, Type<unknown>> = {
  account: AccountProjectionModule,
};

async function bootstrap() {
  if (options.mode === ServiceMode.App) {
    const port = httpPort(DEFAULT_PORT);
    await startHttpApp(AppModule, { service: SERVICE_NAME, port });
    logger.info('service started', { mode: options.mode, port, environment: process.env['NODE_ENV'] });
    return;
  }

  if (options.mode === ServiceMode.AsyncEvent) {
    await startApplicationContext(AccountAsyncEventModule, { service: SERVICE_NAME });
    writeHealthFile();
    logger.info('service started', { mode: options.mode, environment: process.env['NODE_ENV'] });
    return;
  }

  if (options.mode === ServiceMode.Projection) {
    const ids = options.projections.length > 0 ? options.projections : Object.keys(PROJECTIONS);
    await Promise.all(
      ids.map(async (id) => {
        const module = PROJECTIONS[id];
        if (!module) throw new Error(`unknown projection: ${id}`);
        await startApplicationContext(module, { service: SERVICE_NAME });
        logger.info('service started', { mode: options.mode, projection: id });
      })
    );
    writeHealthFile();
  }
}

bootstrap().catch((error) => {
  logger.error('service failed to start', { error });
  process.exit(1);
});
