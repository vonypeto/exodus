import { ObjectId } from '@exodus/object-id';
import type { Filter } from './filter';

/**
 * Database-agnostic repository contract.
 *
 * Every persistence component (MongoDB, PostgreSQL, in-memory fakes) implements
 * this interface, so services depend on the abstraction and never on a driver.
 * The shared contract tests (`@exodus/repository/testing`) prove they behave alike.
 */
export type Entity = { id: ObjectId };

export type SortDirection = 'asc' | 'desc';

export type FindManyOptions<T> = {
  /** Offset paging: fine for small admin tables; prefer `connection()` for feeds/lists. */
  skip?: number;
  limit?: number;
  sort?: { [K in keyof T]?: SortDirection };
};

/** Fields that may be changed after creation (the id never changes). */
export type EntityPatch<T extends Entity> = Partial<Omit<T, 'id'>>;

/** Keyset (cursor) pagination options; ids are time-ordered, so `desc` = newest first. */
export type ConnectionOptions = {
  /** Page size, clamped to 1..`MAX_PAGE_SIZE`. */
  first?: number;
  /** Opaque cursor from a previous page's `pageInfo.endCursor`. */
  after?: string;
  order?: SortDirection;
};

/** One page of results (GraphQL Relay connection shape). */
export type Connection<T> = {
  edges: Array<{ node: T; cursor: string }>;
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
};

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export type CountOptions = {
  /**
   * Stop counting after this many matches (e.g. 10 000). Counting
   * millions of rows is a full index/table scan; cap it for UI badges.
   */
  limit?: number;
};

export interface Repository<T extends Entity> {
  create(entity: T): Promise<T>;
  /**
   * Bulk insert in one round trip (projection rebuilds, imports). Unordered: on
   * a duplicate key the other rows are still written, then `DuplicateKeyError`.
   */
  createMany(entities: readonly T[]): Promise<void>;
  findById(id: ObjectId): Promise<T | null>;
  findOne(filter: Filter<T>): Promise<T | null>;
  findMany(filter?: Filter<T>, options?: FindManyOptions<T>): Promise<T[]>;
  /**
   * Cursor pagination ordered by id. Stable under concurrent inserts and O(page)
   * at any depth, unlike `skip`/offset which rescans every skipped row.
   */
  connection(filter?: Filter<T>, options?: ConnectionOptions): Promise<Connection<T>>;
  /** Exact (or capped) count; prefer `connection().pageInfo.hasNextPage` on hot paths. */
  count(filter?: Filter<T>, options?: CountOptions): Promise<number>;
  exists(filter: Filter<T>): Promise<boolean>;
  updateById(id: ObjectId, patch: EntityPatch<T>): Promise<T | null>;
  /** Returns the number of matched rows; with a `null` condition this is a compare-and-set. */
  updateMany(filter: Filter<T>, patch: EntityPatch<T>): Promise<number>;
  deleteById(id: ObjectId): Promise<boolean>;
}

/** Thrown by every implementation when a unique constraint/index is violated. */
export class DuplicateKeyError extends Error {
  constructor(readonly fields: string[], options?: { cause?: unknown }) {
    super(`duplicate key: fields=${fields.join(',') || 'unknown'}`, options);
    this.name = 'DuplicateKeyError';
  }
}

/** Thrown when a pagination cursor is malformed or was tampered with. */
export class InvalidCursorError extends Error {
  constructor() {
    super('invalid cursor');
    this.name = 'InvalidCursorError';
  }
}
