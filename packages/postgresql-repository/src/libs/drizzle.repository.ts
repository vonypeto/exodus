/* eslint-disable @typescript-eslint/no-explicit-any -- Drizzle's table generics are not expressible for a generic repository */
import {
  SQL,
  and,
  count,
  eq,
  getTableColumns,
  ilike,
  inArray,
  isNotNull,
  isNull,
  like,
  ne,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import type { PgColumn, PgDatabase, PgTable } from 'drizzle-orm/pg-core';
import { ObjectId } from '@exodus/object-id';
import {
  Connection,
  ConnectionOptions,
  CountOptions,
  DuplicateKeyError,
  Entity,
  EntityPatch,
  Filter,
  FilterExpression,
  FilterPredicate,
  FindManyOptions,
  Repository,
  escapeLike,
  findConnection,
  normalizeFilter,
} from '@exodus/repository';

/** Drizzle column types that hold collatable text. */
const TEXT_COLUMN_TYPES: ReadonlySet<string> = new Set(['PgText', 'PgVarchar', 'PgChar']);

const RANGE_SQL = {
  greaterThan: '>',
  greaterThanOrEqual: '>=',
  lesserThan: '<',
  lesserThanOrEqual: '<=',
} as const;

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
/** PostgreSQL allows 65 535 bind parameters per statement; stay well below. */
const INSERT_BATCH_ROWS = 1_000;

/**
 * PostgreSQL implementation of {@link Repository} built on Drizzle ORM.
 *
 * Mirrors `MongooseRepository`: entities use `ObjectId` natively and this class
 * is the only place that knows ids are stored as base58 `text COLLATE "C"`
 * columns (byte order = time order, so keyset pagination uses the PK index).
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

  /** Multi-row inserts in batches; duplicates are skipped, then reported (same as MongoDB `ordered: false`). */
  async createMany(entities: readonly T[]): Promise<void> {
    let inserted = 0;
    for (let start = 0; start < entities.length; start += INSERT_BATCH_ROWS) {
      const batch = entities.slice(start, start + INSERT_BATCH_ROWS);
      const rows = await this.db
        .insert(this.table)
        .values(batch.map((entity) => this.toRow(entity)) as any)
        .onConflictDoNothing()
        .returning({ id: this.column('id') });
      inserted += rows.length;
    }
    if (inserted < entities.length) throw new DuplicateKeyError([]);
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
    if (options.limit !== undefined && options.limit <= 0) return [];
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

  async connection(filter: Filter<T> = {}, options: ConnectionOptions = {}): Promise<Connection<T>> {
    return findConnection((f, o) => this.findMany(f, o), filter, options);
  }

  async count(filter: Filter<T> = {}, options: CountOptions = {}): Promise<number> {
    if (options.limit !== undefined && options.limit <= 0) return 0;
    if (options.limit !== undefined) {
      // COUNT over a LIMITed subquery stops scanning after `limit` rows.
      const capped = this.db
        .select({ one: sql`1` })
        .from(this.table as any)
        .where(this.toWhere(filter))
        .limit(options.limit)
        .as('capped');
      const [result] = await this.db.select({ value: count() }).from(capped);
      return Number(result?.value ?? 0);
    }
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
    const expression = normalizeFilter(filter);
    return expression.type === 'and' && expression.operands.length === 0
      ? undefined
      : this.compile(expression);
  }

  private compile(expression: FilterExpression): SQL {
    if (expression.type === 'predicate') return this.toCondition(expression);
    const parts = expression.operands.map((operand) => this.compile(operand));
    if (expression.type === 'and') return parts.length > 0 ? (and(...parts) as SQL) : sql`true`;
    return parts.length > 0 ? (or(...parts) as SQL) : sql`false`;
  }

  /** Translates one normalized predicate; NULL handling matches MongoDB and in-memory. */
  private toCondition({ field, operator, value }: FilterPredicate): SQL {
    const column = this.column(field);
    const toValue = (v: unknown) => this.toColumnValue(field, v);
    switch (operator) {
      case 'equal':
        return value === null ? isNull(column) : eq(column, toValue(value));
      case 'notEqual':
        // SQL `<>` drops NULL rows; Mongo `$ne` keeps missing fields.
        return value === null
          ? isNotNull(column)
          : (or(ne(column, toValue(value)), isNull(column)) as SQL);
      case 'in': {
        const values = (value as unknown[]).map(toValue);
        return values.length > 0 ? inArray(column, values) : sql`false`;
      }
      case 'notIn': {
        const values = (value as unknown[]).map(toValue);
        return values.length > 0
          ? (or(notInArray(column, values), isNull(column)) as SQL)
          : sql`true`;
      }
      case 'startsWith':
        // LIKE 'x%' on a COLLATE "C" column (and index) is an index range scan.
        return like(this.ordered(field) as unknown as PgColumn, `${escapeLike(String(value))}%`);
      case 'contains':
        return ilike(column, `%${escapeLike(String(value))}%`);
      default:
        return sql`${this.ordered(field)} ${sql.raw(RANGE_SQL[operator])} ${toValue(value)}`;
    }
  }

  /**
   * Missing values first ascending, last descending (MongoDB's order; PostgreSQL's
   * default is the reverse). The `NULLS` clause is added only for nullable columns:
   * on NOT NULL columns (ids, keyset cursors) it would stop a plain B-tree index
   * from serving the `ORDER BY`.
   */
  private toOrderBy(sort: NonNullable<FindManyOptions<T>['sort']>) {
    return Object.entries(sort).map(([field, direction]) => {
      const target = this.ordered(field);
      const nullable = !this.column(field).notNull;
      if (direction === 'desc') return nullable ? sql`${target} desc nulls last` : sql`${target} desc`;
      return nullable ? sql`${target} asc nulls first` : sql`${target} asc`;
    });
  }

  /**
   * Text columns compare byte-wise (`COLLATE "C"`), so ordering, ranges and
   * `startsWith` match MongoDB whatever the database locale is, and ObjectIds
   * (base58, an ASCII-ordered alphabet) sort by time. Migrations declare text
   * columns `COLLATE "C"` so these expressions use the column indexes.
   * Only real text types: uuid, numeric or enum columns cannot take a collation.
   */
  private ordered(field: string): SQL | PgColumn {
    const column = this.column(field);
    return TEXT_COLUMN_TYPES.has(column.columnType) ? sql`${column} collate "C"` : column;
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
