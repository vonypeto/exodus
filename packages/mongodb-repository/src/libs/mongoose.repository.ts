import {
  Connection,
  IndexOptions,
  Model,
  Schema,
  SchemaDefinition,
} from 'mongoose';
import { ObjectId } from '@exodus/object-id';
import {
  Connection as Page,
  ConnectionOptions,
  CountOptions,
  DuplicateKeyError,
  Entity,
  EntityPatch,
  Filter,
  FilterExpression,
  FilterOperator,
  FindManyOptions,
  Repository,
  escapeRegExp,
  findConnection,
  normalizeFilter,
} from '@exodus/repository';

/** Filter operator → MongoDB query operator (semantics live in `normalizeFilter`). */
const MONGO_OPERATORS: Record<Exclude<FilterOperator, 'contains' | 'startsWith'>, string> = {
  equal: '$eq',
  notEqual: '$ne',
  in: '$in',
  notIn: '$nin',
  greaterThan: '$gt',
  greaterThanOrEqual: '$gte',
  lesserThan: '$lt',
  lesserThanOrEqual: '$lte',
};

/**
 * Matches nothing (an empty `$or`): MongoDB rejects `{ $or: [] }`. A fresh
 * object per call, because Mongoose casts query objects in place.
 */
const matchNothing = (): Document => ({ _id: { $in: [] } });

export type MongoIndex = [Record<string, 1 | -1 | 'hashed'>, IndexOptions?];

export type MongoReadPreference = 'primary' | 'primaryPreferred' | 'secondary' | 'secondaryPreferred' | 'nearest';

export const DEFAULT_MONGO_QUERY_TIMEOUT_MS = 10_000;

export type MongooseRepositoryOptions<T extends Entity> = {
  connection: Connection;
  /** Mongoose model name, e.g. `Credential`. */
  name: string;
  /** Collection name; defaults to the lower-cased plural of `name`. */
  collection?: string;
  /** Field definitions, excluding `id` (stored as a Buffer in `_id`). */
  fields: SchemaDefinition;
  /**
   * Declare one index per query shape. For keyset pagination with a filter,
   * lead with the equality fields and end with `_id`, e.g. `[{ status: 1, _id: -1 }]`.
   */
  indexes?: MongoIndex[];
  /** Fields (other than `id`) that hold an ObjectId and are stored as Buffers. */
  objectIdFields?: Array<Exclude<keyof T, 'id'> & string>;
  /**
   * Where reads go (horizontal read scaling). Keep `primary` (default) for data
   * used in compare-and-set or read-after-write; read models can use
   * `secondaryPreferred` and tolerate replication lag.
   */
  readPreference?: MongoReadPreference;
  /** Server-side query time limit (`maxTimeMS`), so one bad query cannot pin a connection. */
  queryTimeoutMs?: number;
};

type Document = Record<string, unknown>;

const MONGO_DUPLICATE_KEY = 11000;

/**
 * MongoDB implementation of {@link Repository}.
 *
 * Entities use `ObjectId` and `Date` natively; this class is the only place
 * that knows they are stored as `Buffer` / BSON values.
 */
export class MongooseRepository<T extends Entity> implements Repository<T> {
  protected readonly model: Model<Document>;
  private readonly objectIdFields: ReadonlySet<string>;
  private readonly readPreference: MongoReadPreference;
  private readonly queryTimeoutMs: number;

  constructor(options: MongooseRepositoryOptions<T>) {
    this.objectIdFields = new Set(options.objectIdFields ?? []);
    this.readPreference = options.readPreference ?? 'primary';
    this.queryTimeoutMs = options.queryTimeoutMs ?? DEFAULT_MONGO_QUERY_TIMEOUT_MS;
    this.model =
      (options.connection.models[options.name] as Model<Document>) ??
      options.connection.model<Document>(
        options.name,
        this.buildSchema(options)
      );
  }

  /** Creates the declared indexes (run from migrations; `autoIndex` is off in production). */
  async ensureIndexes(): Promise<void> {
    await this.model.createIndexes();
  }

  async create(entity: T): Promise<T> {
    try {
      await this.model.create(this.toDocument(entity));
      return entity;
    } catch (error) {
      throw this.translateError(error);
    }
  }

  async createMany(entities: readonly T[]): Promise<void> {
    if (entities.length === 0) return;
    try {
      await this.model.insertMany(
        entities.map((entity) => this.toDocument(entity)),
        { ordered: false, lean: true }
      );
    } catch (error) {
      throw this.translateError(error);
    }
  }

  async findById(id: ObjectId): Promise<T | null> {
    const doc = await this.model
      .findOne({ _id: id.buffer })
      .read(this.readPreference)
      .maxTimeMS(this.queryTimeoutMs)
      .lean()
      .exec();
    return doc ? this.fromDocument(doc as Document) : null;
  }

  async findOne(filter: Filter<T>): Promise<T | null> {
    const doc = await this.model
      .findOne(this.toQuery(filter))
      .read(this.readPreference)
      .maxTimeMS(this.queryTimeoutMs)
      .lean()
      .exec();
    return doc ? this.fromDocument(doc as Document) : null;
  }

  async findMany(
    filter: Filter<T> = {},
    options: FindManyOptions<T> = {}
  ): Promise<T[]> {
    // MongoDB treats limit(0) as "no limit"; every driver returns nothing instead.
    if (options.limit !== undefined && options.limit <= 0) return [];
    let query = this.model
      .find(this.toQuery(filter))
      .read(this.readPreference)
      .maxTimeMS(this.queryTimeoutMs);
    if (options.sort) query = query.sort(this.toSort(options.sort));
    if (options.skip !== undefined) query = query.skip(options.skip);
    if (options.limit !== undefined) query = query.limit(options.limit);
    const docs = await query.lean().exec();
    return (docs as Document[]).map((doc) => this.fromDocument(doc));
  }

  async connection(filter: Filter<T> = {}, options: ConnectionOptions = {}): Promise<Page<T>> {
    return findConnection((f, o) => this.findMany(f, o), filter, options);
  }

  async count(filter: Filter<T> = {}, options: CountOptions = {}): Promise<number> {
    if (options.limit !== undefined && options.limit <= 0) return 0; // Mongo: limit 0 = unlimited
    return this.model
      .countDocuments(this.toQuery(filter), options.limit !== undefined ? { limit: options.limit } : {})
      .read(this.readPreference)
      .maxTimeMS(this.queryTimeoutMs)
      .exec();
  }

  async exists(filter: Filter<T>): Promise<boolean> {
    const found = await this.model
      .exists(this.toQuery(filter))
      .read(this.readPreference)
      .maxTimeMS(this.queryTimeoutMs)
      .exec();
    return found !== null;
  }

  async updateById(id: ObjectId, patch: EntityPatch<T>): Promise<T | null> {
    try {
      const doc = await this.model
        .findOneAndUpdate(
          { _id: id.buffer },
          { $set: this.toPatch(patch) },
          { new: true }
        )
        .lean()
        .exec();
      return doc ? this.fromDocument(doc as Document) : null;
    } catch (error) {
      throw this.translateError(error);
    }
  }

  async updateMany(filter: Filter<T>, patch: EntityPatch<T>): Promise<number> {
    const result = await this.model
      .updateMany(this.toQuery(filter), { $set: this.toPatch(patch) })
      .exec();
    return result.matchedCount;
  }

  async deleteById(id: ObjectId): Promise<boolean> {
    const result = await this.model.deleteOne({ _id: id.buffer }).exec();
    return result.deletedCount > 0;
  }

  // ---- mapping -------------------------------------------------------------

  private buildSchema(options: MongooseRepositoryOptions<T>) {
    const schema = new Schema(
      { _id: { type: Buffer, required: true }, ...options.fields },
      {
        collection: options.collection ?? `${options.name.toLowerCase()}s`,
        versionKey: false,
        id: false,
        // Keep empty objects (e.g. `changes: {}`) instead of dropping them, so documents read back
        // with the same shape as the PostgreSQL repository returns.
        minimize: false,
      }
    );
    for (const [fields, indexOptions] of options.indexes ?? []) {
      schema.index(fields, indexOptions ?? {});
    }
    return schema;
  }

  private toDocument(entity: T): Document {
    const { id, ...rest } = entity;
    return { _id: id.buffer, ...this.toPatch(rest as EntityPatch<T>) };
  }

  private toPatch(patch: EntityPatch<T>): Document {
    const result: Document = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      result[key] = this.toStoredValue(value);
    }
    return result;
  }

  private fromDocument(doc: Document): T {
    const { _id, ...rest } = doc;
    const entity: Document = { id: ObjectId.from(toBuffer(_id)) };
    for (const [key, value] of Object.entries(rest)) {
      entity[key] =
        this.objectIdFields.has(key) && value != null
          ? ObjectId.from(toBuffer(value))
          : value;
    }
    return entity as T;
  }

  private toQuery(filter: Filter<T>): Document {
    return this.compile(normalizeFilter(filter));
  }

  /**
   * Expression tree → MongoDB query. Predicates in an `and` merge into
   * `{ field: { $op: value } }` (the form the planner turns into index bounds);
   * a repeated operator on one field falls back to `$and`.
   */
  private compile(expression: FilterExpression): Document {
    if (expression.type === 'predicate') return this.compile({ type: 'and', operands: [expression] });
    if (expression.type === 'or') {
      if (expression.operands.length === 0) return matchNothing();
      return { $or: expression.operands.map((operand) => this.compile(operand)) };
    }

    const query: Record<string, Document> & { $and?: Document[] } = {};
    const extra: Document[] = [];
    for (const operand of expression.operands) {
      if (operand.type !== 'predicate') {
        extra.push(this.compile(operand));
        continue;
      }
      const path = operand.field === 'id' ? '_id' : operand.field;
      const condition = this.toCondition(operand.operator, operand.value);
      const slot = (query[path] ??= {});
      if (Object.keys(condition).some((op) => op in slot)) extra.push({ [path]: condition });
      else Object.assign(slot, condition);
    }
    if (extra.length > 0) query.$and = extra;
    return query;
  }

  private toCondition(operator: FilterOperator, value: unknown): Document {
    switch (operator) {
      case 'startsWith':
        return { $regex: `^${escapeRegExp(String(value))}` }; // anchored + case-sensitive: index range scan
      case 'contains':
        return { $regex: escapeRegExp(String(value)), $options: 'i' };
      default:
        return { [MONGO_OPERATORS[operator]]: this.toStoredValue(value) };
    }
  }

  private toSort(sort: NonNullable<FindManyOptions<T>['sort']>) {
    const result: Record<string, 1 | -1> = {};
    for (const [key, direction] of Object.entries(sort)) {
      result[key === 'id' ? '_id' : key] = direction === 'desc' ? -1 : 1;
    }
    return result;
  }

  private toStoredValue(value: unknown): unknown {
    if (value instanceof ObjectId) return value.buffer;
    if (Array.isArray(value)) return value.map((v) => this.toStoredValue(v));
    return value;
  }

  private translateError(error: unknown): unknown {
    const mongoError = error as { code?: number; keyPattern?: object };
    if (mongoError?.code === MONGO_DUPLICATE_KEY) {
      return new DuplicateKeyError(Object.keys(mongoError.keyPattern ?? {}), {
        cause: error,
      });
    }
    return error;
  }
}

/** Mongo returns BSON `Binary` for Buffer fields on lean queries. */
function toBuffer(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) return value;
  const binary = value as { buffer?: Uint8Array };
  if (binary?.buffer instanceof Uint8Array) return Buffer.from(binary.buffer);
  throw new TypeError('expected a Buffer or BSON Binary value');
}
