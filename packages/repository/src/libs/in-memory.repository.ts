import { ObjectId } from '@exodus/object-id';
import {
  DuplicateKeyError,
  Entity,
  EntityPatch,
  Filter,
  FilterCondition,
  FindManyOptions,
  Repository,
  isFilterIn,
  isFilterNotEqual,
} from './types';

/**
 * In-memory implementation of {@link Repository} for unit tests and local
 * prototyping. Behaves like the database implementations, including unique keys.
 */
export class InMemoryRepository<T extends Entity> implements Repository<T> {
  private readonly items = new Map<string, T>();

  constructor(private readonly uniqueFields: Array<keyof T & string> = []) {}

  async create(entity: T): Promise<T> {
    this.assertUnique(entity);
    this.items.set(key(entity.id), clone(entity));
    return entity;
  }

  async findById(id: ObjectId): Promise<T | null> {
    const item = this.items.get(key(id));
    return item ? clone(item) : null;
  }

  async findOne(filter: Filter<T>): Promise<T | null> {
    return (await this.findMany(filter, { limit: 1 }))[0] ?? null;
  }

  async findMany(
    filter: Filter<T> = {},
    options: FindManyOptions<T> = {}
  ): Promise<T[]> {
    let result = [...this.items.values()].filter((item) =>
      matches(item, filter)
    );
    for (const [field, direction] of Object.entries(options.sort ?? {}).reverse()) {
      const sign = direction === 'desc' ? -1 : 1;
      result = result.sort(
        (a, b) => sign * compare(a[field as keyof T], b[field as keyof T])
      );
    }
    const start = options.skip ?? 0;
    const end = options.limit !== undefined ? start + options.limit : undefined;
    return result.slice(start, end).map(clone);
  }

  async count(filter: Filter<T> = {}): Promise<number> {
    return (await this.findMany(filter)).length;
  }

  async exists(filter: Filter<T>): Promise<boolean> {
    return (await this.count(filter)) > 0;
  }

  async updateById(id: ObjectId, patch: EntityPatch<T>): Promise<T | null> {
    const current = this.items.get(key(id));
    if (!current) return null;
    const next = { ...current, ...definedOnly(patch) } as T;
    this.assertUnique(next, current.id);
    this.items.set(key(id), next);
    return clone(next);
  }

  async updateMany(filter: Filter<T>, patch: EntityPatch<T>): Promise<number> {
    const targets = await this.findMany(filter);
    for (const item of targets) await this.updateById(item.id, patch);
    return targets.length;
  }

  async deleteById(id: ObjectId): Promise<boolean> {
    return this.items.delete(key(id));
  }

  private assertUnique(entity: T, ignoreId?: ObjectId) {
    if (!ignoreId && this.items.has(key(entity.id))) {
      throw new DuplicateKeyError(['id']);
    }
    const others = [...this.items.values()].filter(
      (item) => !ignoreId || !item.id.equals(ignoreId)
    );
    for (const field of this.uniqueFields) {
      if (others.some((item) => equals(item[field], entity[field]))) {
        throw new DuplicateKeyError([field]);
      }
    }
  }
}

const key = (id: ObjectId) => id.toString();

function clone<T>(item: T): T {
  return { ...item };
}

function definedOnly<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined)
  ) as Partial<T>;
}

function equals(a: unknown, b: unknown): boolean {
  if (b === null) return a === null || a === undefined;
  if (a instanceof ObjectId && b instanceof ObjectId) return a.equals(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function compare(a: unknown, b: unknown): number {
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (a instanceof ObjectId && b instanceof ObjectId) return a.compare(b);
  return String(a).localeCompare(String(b));
}

function matches<T>(item: T, filter: Filter<T>): boolean {
  return (
    Object.entries(filter) as Array<[keyof T, FilterCondition<unknown>]>
  ).every(([field, condition]) => {
    if (condition === undefined) return true;
    const value = item[field];
    if (isFilterIn(condition)) return condition.$in.some((v) => equals(value, v));
    if (isFilterNotEqual(condition)) return !equals(value, condition.$ne);
    return equals(value, condition);
  });
}
