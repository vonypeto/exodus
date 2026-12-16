import type { ModuleMetadata } from '@nestjs/common';
import type {
  KafkaStreamAdapterOptions,
  MongoConfigAdapterOptions,
  MongoStoreAdapterOptions,
  PostgresConfigAdapterOptions,
  PostgresStoreAdapterOptions,
} from '@exodus/arque';

/** Configure exactly one store and one config adapter (MongoDB or PostgreSQL). */
export type ArqueModuleOptions = {
  store: {
    mongo?: MongoStoreAdapterOptions;
    postgresql?: PostgresStoreAdapterOptions;
  };
  stream: {
    kafka?: KafkaStreamAdapterOptions;
  };
  config: {
    mongo?: MongoConfigAdapterOptions;
    postgres?: PostgresConfigAdapterOptions;
  };
};

export type ArqueModuleAsyncOptions = Pick<ModuleMetadata, 'imports'> & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Nest factory signature
  useFactory?: (...args: any[]) => Promise<ArqueModuleOptions> | ArqueModuleOptions;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Nest injection tokens
  inject?: any[];
};
