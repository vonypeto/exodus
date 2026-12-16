import 'reflect-metadata';
import { Logger } from '@exodus/logger';
import {
  ServiceMode,
  httpPort,
  startApplicationContext,
  startHttpApp,
  writeHealthFile,
} from '@exodus/nestjs-infra';
import { AppModule } from './apps/app/app.module';
import { AuthAsyncEventModule } from './apps/async-event/async-event.module';
import { DEFAULT_PORT, SERVICE_NAME } from './libs/config';
import { options } from './program';

const logger = new Logger([SERVICE_NAME]);

async function bootstrap() {
  if (options.mode === ServiceMode.App) {
    const port = httpPort(DEFAULT_PORT);
    await startHttpApp(AppModule, { service: SERVICE_NAME, port });
    logger.info('service started', { mode: options.mode, port, environment: process.env['NODE_ENV'] });
    return;
  }

  if (options.mode === ServiceMode.AsyncEvent) {
    await startApplicationContext(AuthAsyncEventModule, { service: SERVICE_NAME });
    writeHealthFile();
    logger.info('service started', { mode: options.mode, environment: process.env['NODE_ENV'] });
    return;
  }

  throw new Error(`${SERVICE_NAME} does not support mode '${options.mode}'`);
}

bootstrap().catch((error) => {
  logger.error('service failed to start', { error });
  process.exit(1);
});
