import { ObjectId } from '@exodus/object-id';
import type { Filter } from './filter';
import {
  Connection,
  ConnectionOptions,
  DEFAULT_PAGE_SIZE,
  Entity,
  FindManyOptions,
  InvalidCursorError,
  MAX_PAGE_SIZE,
} from './types';

const OBJECT_ID_BYTES = 16;

/** Opaque cursor: base64url of the id bytes (clients must not parse it). */
export function encodeCursor(id: ObjectId): string {
  return id.buffer.toString('base64url');
}

export function decodeCursor(cursor: string): ObjectId {
  const bytes = Buffer.from(cursor, 'base64url');
  if (bytes.length !== OBJECT_ID_BYTES || encodeCursor(ObjectId.from(bytes)) !== cursor) {
    throw new InvalidCursorError();
  }
  return ObjectId.from(bytes);
}

type FindMany<T extends Entity> = (filter: Filter<T>, options: FindManyOptions<T>) => Promise<T[]>;

/**
 * Keyset pagination built only on `findMany`, so every implementation shares
 * one algorithm (DRY): fetch `first + 1` rows past the cursor to learn
 * `hasNextPage` without counting.
 */
export async function findConnection<T extends Entity>(
  findMany: FindMany<T>,
  filter: Filter<T> = {},
  options: ConnectionOptions = {}
): Promise<Connection<T>> {
  const first = Math.min(Math.max(options.first ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const order = options.order ?? 'desc';
  if (options.after && (filter as Record<string, unknown>)['id'] !== undefined) {
    throw new Error('connection(): filtering on `id` together with `after` is not supported');
  }
  const after = options.after ? decodeCursor(options.after) : undefined;
  const keyset = after
    ? { id: order === 'desc' ? { lesserThan: after } : { greaterThan: after } }
    : {};

  const rows = await findMany({ ...filter, ...keyset } as Filter<T>, {
    sort: { id: order } as FindManyOptions<T>['sort'],
    limit: first + 1,
  });

  const page = rows.slice(0, first);
  const edges = page.map((node) => ({ node, cursor: encodeCursor(node.id) }));
  return {
    edges,
    pageInfo: {
      hasNextPage: rows.length > first,
      endCursor: edges.at(-1)?.cursor ?? null,
    },
  };
}
