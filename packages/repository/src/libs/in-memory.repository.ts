import { ObjectId } from '@exodus/object-id';
import { findConnection } from './connection';
import {
  Filter,
  compareValues,
  matchesExpression,
  normalizeFilter,
  valuesEqual,
} from './filter';
import {
  Connection,
  ConnectionOptions,
  CountOptions,
  DuplicateKeyError,
  Entity,
  EntityPatch,
  FindManyOptions,
  Repository,
} from './types';

/**
 * In-memory implementation of {@link Repository} for unit tests and local
 * prototyping. Behaves like the database implementations, including unique keys
 * and every filter operator (it passes the same contract tests).
 */
export class InMemoryRepository<T extends Entity> implements Repository<T> {
  private readonly items = new Map<string, T>();

  constructor(private readonly uniqueFields: Array<keyof T & string> = []) {}

  async create(entity: T): Promise<T> {
    this.assertUnique(entity);
    this.items.set(key(entity.id), clone(entity));
    return entity;
  }

  async createMany(entities: readonly T[]): Promise<void> {
    let duplicate: DuplicateKeyError | undefined;
    for (const entity of entities) {
      try {
        await this.create(entity);
      } catch (error) {
        if (!(error instanceof DuplicateKeyError)) throw error;
        duplicate ??= error;
      }
    }
    if (duplicate) throw duplicate;
  }

  async findById(id: ObjectId): Promise<T | null> {
    const item = this.items.get(key(id));
    return item ? clone(item) : null;
  }

  async findOne(filter: Filter<T>): Promise<T | null> {
    return (await this.findMany(filter, { limit: 1 }))[0] ?? null;
  }

  async findMany(filter: Filter<T> = {}, options: FindManyOptions<T> = {}): Promise<T[]> {
    if (options.limit !== undefined && options.limit <= 0) return [];
    const expression = normalizeFilter(filter);
    let result = [...this.items.values()].filter((item) =>
      matchesExpression(item as Record<string, unknown>, expression)
    );
    for (const [field, direction] of Object.entries(options.sort ?? {}).reverse()) {
      const sign = direction === 'desc' ? -1 : 1;
      result = result.sort(
        (a, b) => sign * compareValues(a[field as keyof T], b[field as keyof T])
      );
    }
    const start = options.skip ?? 0;
    const end = options.limit !== undefined ? start + options.limit : undefined;
    return result.slice(start, end).map(clone);
  }

  async connection(filter: Filter<T> = {}, options: ConnectionOptions = {}): Promise<Connection<T>> {
    return findConnection((f, o) => this.findMany(f, o), filter, options);
  }

  async count(filter: Filter<T> = {}, options: CountOptions = {}): Promise<number> {
    const total = (await this.findMany(filter)).length;
    return options.limit !== undefined ? Math.max(0, Math.min(total, options.limit)) : total;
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
      if (others.some((item) => valuesEqual(item[field], entity[field]))) {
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
