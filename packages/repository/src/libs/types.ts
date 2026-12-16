import { ObjectId } from '@exodus/object-id';

/**
 * Database-agnostic repository contract.
 *
 * Every persistence component (MongoDB, PostgreSQL, in-memory fakes) implements
 * this interface, so services depend on the abstraction and never on a driver.
 */
export type Entity = { id: ObjectId };

/**
 * Equality, membership or inequality on a single field.
 * `null` matches a field that is missing or null (`{ $ne: null }` the opposite),
 * which makes compare-and-set updates possible, e.g. `{ id, revokedAt: null }`.
 */
export type FilterCondition<V> = V | null | { $in: readonly V[] } | { $ne: V | null };

/** Field-level filter: every listed field must match (logical AND). */
export type Filter<T> = { [K in keyof T]?: FilterCondition<T[K]> };

export type SortDirection = 'asc' | 'desc';

export type FindManyOptions<T> = {
  skip?: number;
  limit?: number;
  sort?: { [K in keyof T]?: SortDirection };
};

/** Fields that may be changed after creation (the id never changes). */
export type EntityPatch<T extends Entity> = Partial<Omit<T, 'id'>>;

export interface Repository<T extends Entity> {
  create(entity: T): Promise<T>;
  findById(id: ObjectId): Promise<T | null>;
  findOne(filter: Filter<T>): Promise<T | null>;
  findMany(filter?: Filter<T>, options?: FindManyOptions<T>): Promise<T[]>;
  count(filter?: Filter<T>): Promise<number>;
  exists(filter: Filter<T>): Promise<boolean>;
  updateById(id: ObjectId, patch: EntityPatch<T>): Promise<T | null>;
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

function isOperator(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !(value instanceof ObjectId) &&
    !(value instanceof Date) &&
    !Buffer.isBuffer(value) &&
    !Array.isArray(value)
  );
}

export function isFilterIn<V>(
  condition: FilterCondition<V>
): condition is { $in: readonly V[] } {
  return isOperator(condition) && '$in' in condition;
}

export function isFilterNotEqual<V>(
  condition: FilterCondition<V>
): condition is { $ne: V | null } {
  return isOperator(condition) && '$ne' in condition;
}
