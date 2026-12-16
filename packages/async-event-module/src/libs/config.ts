import { Logger } from '@nestjs/common';
import type { AsyncEvent } from './types';

/** Optional TLS/SASL (unset = plaintext, no authentication). */
export type KafkaClientSecurity = {
  ssl?: boolean;
  sasl?: { mechanism: 'plain' | 'scram-sha-256' | 'scram-sha-512'; username: string; password: string };
};

/** Single Redis node or a cluster (used for delayed events and deduplication). */
export type RedisConnectionOptions =
  | { host: string; port?: number; tls?: boolean; username?: string; password?: string }
  | { cluster: { nodes: { host: string; port: number }[] } };

/** Producer side (`AsyncEventDispatcherModule`). */
export type AsyncEventDispatcherModuleOptions = {
  id: string;
  /** Required for delayed or scheduled async events (BullMQ). */
  redis?: RedisConnectionOptions;
  kafka: KafkaClientSecurity & {
    brokers: string[];
    /** In milliseconds. */
    transactionTimeout?: number;
  };
  bullmq?: { worker?: { concurrency?: number } };
  categories?: { name: string; allocation: number }[];
  logger?: Logger;
};

/** Consumer side (`AsyncEventModule`). */
export type AsyncEventModuleOptions = {
  context: string;
  kafka: KafkaClientSecurity & { brokers: string[] };
  logger?: Logger;
  concurrency?: number;
  onAsyncEventReceived?: (event: AsyncEvent, context: string) => Promise<void>;
  onAsyncEventProcessed?: (event: AsyncEvent, context: string) => Promise<void>;
  /** Enables per-event deduplication. */
  redis?: RedisConnectionOptions;
};
