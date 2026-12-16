/* eslint-disable @typescript-eslint/no-explicit-any -- Drizzle's table generics are not expressible for a generic repository */
import {
  SQL,
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  ne,
} from 'drizzle-orm';
import type { PgColumn, PgDatabase, PgTable } from 'drizzle-orm/pg-core';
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
} from '@exodus/repository';

/** Any Drizzle PostgreSQL database (node-postgres in production, PGlite in tests). */
export type PostgresDatabase = PgDatabase<any, any, any>;

export type DrizzleRepositoryOptions<T extends Entity> = {
  db: PostgresDatabase;
  /** Drizzle table whose TypeScript column keys match the entity field names. */
  table: PgTable;
  /** Fields (other than `id`) that hold an ObjectId and are stored as text. */
  objectIdFields?: Array<Exclude<keyof T, 'id'> & string>;
};

type Row = Record<string, unknown>;

const PG_UNIQUE_VIOLATION = '23505';

/**
 * PostgreSQL implementation of {@link Repository} built on Drizzle ORM.
 *
 * Mirrors `MongooseRepository`: entities use `ObjectId` natively and this class
 * is the only place that knows ids are stored as base58 `text` columns.
 */
export class DrizzleRepository<T extends Entity> implements Repository<T> {
  private readonly db: PostgresDatabase;
  private readonly table: PgTable;
  private readonly columns: Record<string, PgColumn>;
  private readonly objectIdFields: ReadonlySet<string>;

  constructor(options: DrizzleRepositoryOptions<T>) {
    this.db = options.db;
    this.table = options.table;
    this.columns = getTableColumns(options.table) as Record<string, PgColumn>;
    this.objectIdFields = new Set(['id', ...(options.objectIdFields ?? [])]);
  }

  async create(entity: T): Promise<T> {
    try {
      await this.db.insert(this.table).values(this.toRow(entity) as any);
      return entity;
    } catch (error) {
      throw translateError(error);
    }
  }

  async findById(id: ObjectId): Promise<T | null> {
    return this.findOne({ id } as Filter<T>);
  }

  async findOne(filter: Filter<T>): Promise<T | null> {
    return (await this.findMany(filter, { limit: 1 }))[0] ?? null;
  }

  async findMany(
    filter: Filter<T> = {},
    options: FindManyOptions<T> = {}
  ): Promise<T[]> {
    let query = this.db
      .select()
      .from(this.table as any)
      .where(this.toWhere(filter))
      .$dynamic();
    if (options.sort) query = query.orderBy(...this.toOrderBy(options.sort));
    if (options.limit !== undefined) query = query.limit(options.limit);
    if (options.skip !== undefined) query = query.offset(options.skip);
    const rows = (await query) as Row[];
    return rows.map((row) => this.fromRow(row));
  }

  async count(filter: Filter<T> = {}): Promise<number> {
    const [result] = await this.db
      .select({ value: count() })
      .from(this.table as any)
      .where(this.toWhere(filter));
    return Number(result?.value ?? 0);
  }

  async exists(filter: Filter<T>): Promise<boolean> {
    return (await this.findOne(filter)) !== null;
  }

  async updateById(id: ObjectId, patch: EntityPatch<T>): Promise<T | null> {
    const values = this.toRow(patch as Partial<T>);
    if (Object.keys(values).length === 0) return this.findById(id);
    try {
      const rows = (await this.db
        .update(this.table)
        .set(values as any)
        .where(eq(this.column('id'), id.toString()))
        .returning()) as Row[];
      return rows[0] ? this.fromRow(rows[0]) : null;
    } catch (error) {
      throw translateError(error);
    }
  }

  async updateMany(filter: Filter<T>, patch: EntityPatch<T>): Promise<number> {
    const values = this.toRow(patch as Partial<T>);
    if (Object.keys(values).length === 0) return this.count(filter);
    const rows = await this.db
      .update(this.table)
      .set(values as any)
      .where(this.toWhere(filter))
      .returning({ id: this.column('id') });
    return rows.length;
  }

  async deleteById(id: ObjectId): Promise<boolean> {
    const rows = await this.db
      .delete(this.table)
      .where(eq(this.column('id'), id.toString()))
      .returning({ id: this.column('id') });
    return rows.length > 0;
  }

  // ---- mapping -------------------------------------------------------------

  private column(field: string): PgColumn {
    const column = this.columns[field];
    if (!column) throw new Error(`unknown column: ${field}`);
    return column;
  }

  private toRow(entity: Partial<T>): Row {
    const row: Row = {};
    for (const [field, value] of Object.entries(entity)) {
      if (value === undefined) continue;
      row[field] = this.toColumnValue(field, value);
    }
    return row;
  }

  private fromRow(row: Row): T {
    const entity: Row = {};
    for (const [field, value] of Object.entries(row)) {
      entity[field] =
        this.objectIdFields.has(field) && typeof value === 'string'
          ? ObjectId.from(value)
          : value ?? undefined;
    }
    return entity as T;
  }

  private toColumnValue(field: string, value: unknown): unknown {
    if (value instanceof ObjectId) return value.toString();
    if (this.objectIdFields.has(field) && Buffer.isBuffer(value)) {
      return ObjectId.from(value).toString();
    }
    return value;
  }

  private toWhere(filter: Filter<T>): SQL | undefined {
    const conditions: SQL[] = [];
    for (const [field, condition] of Object.entries(filter) as Array<
      [string, FilterCondition<unknown>]
    >) {
      if (condition === undefined) continue;
      const column = this.column(field);
      if (condition === null) {
        conditions.push(isNull(column));
      } else if (isFilterIn(condition)) {
        const values = condition.$in.map((v) => this.toColumnValue(field, v));
        conditions.push(inArray(column, values as unknown[]));
      } else if (isFilterNotEqual(condition)) {
        conditions.push(
          condition.$ne === null
            ? isNotNull(column)
            : ne(column, this.toColumnValue(field, condition.$ne))
        );
      } else {
        conditions.push(eq(column, this.toColumnValue(field, condition)));
      }
    }
    return conditions.length > 0 ? and(...conditions) : undefined;
  }

  private toOrderBy(sort: NonNullable<FindManyOptions<T>['sort']>) {
    return Object.entries(sort).map(([field, direction]) =>
      direction === 'desc' ? desc(this.column(field)) : asc(this.column(field))
    );
  }
}

/** Drizzle wraps driver errors; unwrap to find the Postgres error code. */
function translateError(error: unknown): unknown {
  const candidates = [error, (error as { cause?: unknown })?.cause];
  for (const candidate of candidates) {
    const pgError = candidate as { code?: string; constraint?: string };
    if (pgError?.code === PG_UNIQUE_VIOLATION) {
      return new DuplicateKeyError(
        pgError.constraint ? [pgError.constraint] : [],
        { cause: error }
      );
    }
  }
  return error;
}
