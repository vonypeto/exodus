import { Logger } from '@nestjs/common';
import type { AsyncEvent } from './types';

/** Single Redis node or a cluster (used for delayed events and deduplication). */
export type RedisConnectionOptions =
  | { host: string; port?: number }
  | { cluster: { nodes: { host: string; port: number }[] } };

/** Producer side (`AsyncEventDispatcherModule`). */
export type AsyncEventDispatcherModuleOptions = {
  id: string;
  /** Required for delayed or scheduled async events (BullMQ). */
  redis?: RedisConnectionOptions;
  kafka: {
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
  kafka: { brokers: string[] };
  logger?: Logger;
  concurrency?: number;
  onAsyncEventReceived?: (event: AsyncEvent, context: string) => Promise<void>;
  onAsyncEventProcessed?: (event: AsyncEvent, context: string) => Promise<void>;
  /** Enables per-event deduplication. */
  redis?: RedisConnectionOptions;
};
