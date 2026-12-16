import Decimal from 'decimal.js';
import { Binary, Decimal128 } from 'mongodb';
import { ObjectId } from '@exodus/object-id';
import type { ArqueModuleOptions } from '@exodus/nestjs-arque-module';
import { ConfigService } from '@exodus/config';
import { kafkaBrokers, kafkaSecurity } from './kafka.config';

const STREAM_PREFIX = 'exodus';
const ONE_KIB = 1024;
const ONE_MIB = 1024 * ONE_KIB;

/** Stores ObjectId as binary and Decimal as Decimal128 in the event store. */
export const ArqueStoreSerializers = [
  {
    type: ObjectId,
    name: 'ObjectId',
    serialize: (value: ObjectId) => value.buffer,
    deserialize: (value: Binary | Buffer) =>
      ObjectId.from(
        Buffer.isBuffer(value) ? value : Buffer.from(value.buffer)
      ),
  },
  {
    type: Decimal,
    name: 'Decimal',
    serialize: (value: Decimal) => new Decimal128(value.toString()),
    deserialize: (value: Decimal128) => new Decimal(value.toString()),
  },
];

/** Stores ObjectId as base64 and Decimal as a string on the Kafka stream. */
export const ArqueStreamSerializers = [
  {
    type: ObjectId,
    name: 'ObjectId',
    serialize: (value: ObjectId) => value.buffer.toString('base64'),
    deserialize: (value: string) => ObjectId.from(Buffer.from(value, 'base64')),
  },
  {
    type: Decimal,
    name: 'Decimal',
    serialize: (value: Decimal) => value.toString(),
    deserialize: (value: string) => new Decimal(value),
  },
];

function kafkaStreamOptions(config: ConfigService) {
  const production = config.getString('NODE_ENV', { optional: true }) === 'production';
  return {
    kafka: {
      brokers: kafkaBrokers(config),
      ...kafkaSecurity(config),
      serializers: ArqueStreamSerializers,
      prefix: STREAM_PREFIX,
      minBytes: production ? ONE_KIB : 1,
      maxBytes: 10 * ONE_MIB,
      maxBytesPerPartition: 2 * ONE_MIB,
    },
  };
}

/**
 * How long the broker caches which projection streams subscribe to an event type. Short, so a
 * projection deployed later (e.g. a new service) receives events within seconds, not an hour.
 */
function streamCacheTTL(config: ConfigService): number {
  return config.getNumber('ARQUE_STREAM_CACHE_TTL_MS', { optional: true }) ?? 30_000;
}

/** Event store + projection config in MongoDB, stream on Kafka. */
export function arqueMongoOptions(config: ConfigService): ArqueModuleOptions {
  const uri = config.getString('EVENT_STORE_MONGODB_URI');
  return {
    config: {
      mongo: {
        uri,
        maxPoolSize: config.getPositiveInteger('ARQUE_CONFIG_MONGO_MAX_POOL_SIZE', {
          optional: true,
        }),
        cacheTTL: streamCacheTTL(config),
      },
    },
    store: {
      mongo: {
        uri,
        serializers: ArqueStoreSerializers,
        maxPoolSize: config.getPositiveInteger('ARQUE_STORE_MONGO_MAX_POOL_SIZE', {
          optional: true,
        }),
      },
    },
    stream: kafkaStreamOptions(config),
  };
}

/** Event store + projection config in PostgreSQL, stream on Kafka. */
export function arquePostgresOptions(config: ConfigService): ArqueModuleOptions {
  const uri = config.getString('EVENT_STORE_POSTGRESQL_URI');
  return {
    config: {
      postgres: {
        uri,
        max: config.getPositiveInteger('ARQUE_CONFIG_POSTGRES_POOL_SIZE', {
          optional: true,
        }),
        cacheTTL: streamCacheTTL(config),
      },
    },
    store: {
      postgresql: {
        uri,
        serializers: ArqueStoreSerializers,
        max: config.getPositiveInteger('ARQUE_STORE_POSTGRES_POOL_SIZE', {
          optional: true,
        }),
      },
    },
    stream: kafkaStreamOptions(config),
  };
}
