import {
  Connection,
  IndexOptions,
  Model,
  Schema,
  SchemaDefinition,
} from 'mongoose';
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

export type MongoIndex = [Record<string, 1 | -1>, IndexOptions?];

export type MongooseRepositoryOptions<T extends Entity> = {
  connection: Connection;
  /** Mongoose model name, e.g. `Credential`. */
  name: string;
  /** Collection name; defaults to the lower-cased plural of `name`. */
  collection?: string;
  /** Field definitions, excluding `id` (stored as a Buffer in `_id`). */
  fields: SchemaDefinition;
  indexes?: MongoIndex[];
  /** Fields (other than `id`) that hold an ObjectId and are stored as Buffers. */
  objectIdFields?: Array<Exclude<keyof T, 'id'> & string>;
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

  constructor(options: MongooseRepositoryOptions<T>) {
    this.objectIdFields = new Set(options.objectIdFields ?? []);
    this.model =
      (options.connection.models[options.name] as Model<Document>) ??
      options.connection.model<Document>(
        options.name,
        this.buildSchema(options)
      );
  }

  /** Creates the declared indexes (used by migrations in production). */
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

  async findById(id: ObjectId): Promise<T | null> {
    const doc = await this.model.findOne({ _id: id.buffer }).lean().exec();
    return doc ? this.fromDocument(doc as Document) : null;
  }

  async findOne(filter: Filter<T>): Promise<T | null> {
    const doc = await this.model
      .findOne(this.toQuery(filter))
      .lean()
      .exec();
    return doc ? this.fromDocument(doc as Document) : null;
  }

  async findMany(
    filter: Filter<T> = {},
    options: FindManyOptions<T> = {}
  ): Promise<T[]> {
    let query = this.model.find(this.toQuery(filter));
    if (options.sort) query = query.sort(this.toSort(options.sort));
    if (options.skip !== undefined) query = query.skip(options.skip);
    if (options.limit !== undefined) query = query.limit(options.limit);
    const docs = await query.lean().exec();
    return (docs as Document[]).map((doc) => this.fromDocument(doc));
  }

  async count(filter: Filter<T> = {}): Promise<number> {
    return this.model.countDocuments(this.toQuery(filter)).exec();
  }

  async exists(filter: Filter<T>): Promise<boolean> {
    return (await this.model.exists(this.toQuery(filter))) !== null;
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
    const query: Document = {};
    for (const [key, condition] of Object.entries(filter) as Array<
      [string, FilterCondition<unknown>]
    >) {
      if (condition === undefined) continue;
      const field = key === 'id' ? '_id' : key;
      if (isFilterIn(condition)) {
        query[field] = { $in: condition.$in.map((v) => this.toStoredValue(v)) };
      } else if (isFilterNotEqual(condition)) {
        query[field] = { $ne: this.toStoredValue(condition.$ne) };
      } else {
        query[field] = this.toStoredValue(condition);
      }
    }
    return query;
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
