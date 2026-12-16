import 'reflect-metadata';
import { runService } from '@exodus/nestjs-infra';
import { AppModule } from './app/app.module';
import { AsyncModule } from './async/async.module';
import { AccountProjectionModule } from './projections/account/account-projection.module';
import { DEFAULT_PORT, SERVICE_NAME } from './libs/service';

runService({
  name: SERVICE_NAME,
  app: AppModule,
  async: AsyncModule,
  projections: { account: AccountProjectionModule },
  defaultPort: DEFAULT_PORT,
}).catch((error) => {
  console.error(`${SERVICE_NAME} failed to start`, error);
  process.exit(1);
});
