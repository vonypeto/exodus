import { DynamicModule } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigService } from '@exodus/config';
import { MongoDatabaseModuleOptions, mongooseOptions } from './config';

/**
 * MongoDB persistence component. Import it in a service's root module and
 * register Mongo repositories with `inject: [MongoTokens.Connection]`.
 */
export class MongoDatabaseModule {
  static forRoot(options: MongoDatabaseModuleOptions): DynamicModule {
    return MongooseModule.forRootAsync({
      useFactory: (config: ConfigService) => mongooseOptions(config, options),
      inject: [ConfigService],
    });
  }
}
