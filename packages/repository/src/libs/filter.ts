import { ObjectId } from '@exodus/object-id';

/**
 * Filter conditions, supported identically by every repository
 * (in-memory, MongoDB, PostgreSQL). Several operators on one field are ANDed,
 * e.g. `{ createdAt: { greaterThanOrEqual: from, lesserThan: to } }`.
 *
 * `null` semantics are the same everywhere: `equal: null` matches a missing or
 * null field; `notEqual`/`notIn` also match missing fields (Mongo semantics;
 * PostgreSQL adds `OR column IS NULL`).
 *
 * Scaling notes: `equal`, `in`, ranges and `startsWith` (an anchored prefix) can
 * use a B-tree index. `notEqual`/`notIn` (low selectivity, `OR IS NULL` in SQL)
 * and `contains` scan rows: keep them on small or pre-filtered sets, or move
 * text search to a search index. `contains` folds case for ASCII letters on every
 * driver; non-ASCII case folding is driver-specific (PostgreSQL `COLLATE "C"`
 * folds ASCII only).
 */
export type FilterCondition<V> = {
  equal?: V | null;
  notEqual?: V | null;
  in?: readonly V[];
  notIn?: readonly V[];
  greaterThan?: V;
  greaterThanOrEqual?: V;
  lesserThan?: V;
  lesserThanOrEqual?: V;
  /** Case-sensitive prefix match on strings (index-friendly). Input is escaped. */
  startsWith?: Extract<V, string>;
  /** Case-insensitive substring match on strings (full scan). Input is escaped. */
  contains?: Extract<V, string>;
};

/** Field conditions; a plain value (or `null`) is shorthand for `{ equal: value }`. */
export type FieldFilter<T> = {
  [K in keyof T]?: T[K] | null | FilterCondition<NonNullable<T[K]>>;
};

/**
 * Field conditions plus nested logical groups. `and`/`or` are reserved keys,
 * so entities must not have fields with those names.
 *
 * @example
 * { status: 'ACTIVE', or: [{ email: { startsWith: 'ada' } }, { username: { startsWith: 'ada' } }] }
 */
export type Filter<T> = FieldFilter<T> & {
  and?: Filter<T>[];
  or?: Filter<T>[];
};

export type FilterOperator = keyof FilterCondition<unknown>;

/** One normalized comparison. */
export type FilterPredicate = { type: 'predicate'; field: string; operator: FilterOperator; value: unknown };

/** Normalized filter tree: drivers translate this, never the raw filter. */
export type FilterExpression =
  | FilterPredicate
  | { type: 'and' | 'or'; operands: FilterExpression[] };

const OPERATORS: ReadonlySet<string> = new Set<FilterOperator>([
  'equal',
  'notEqual',
  'in',
  'notIn',
  'greaterThan',
  'greaterThanOrEqual',
  'lesserThan',
  'lesserThanOrEqual',
  'startsWith',
  'contains',
]);

const LOGICAL_KEYS: ReadonlySet<string> = new Set(['and', 'or']);

/** Protects the database from pathological filters built from user input. */
export const MAX_FILTER_DEPTH = 8;
export const MAX_IN_VALUES = 1_000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !(value instanceof ObjectId) &&
    !(value instanceof Date) &&
    !Buffer.isBuffer(value) &&
    !Array.isArray(value)
  );
}

const RANGE_OPERATORS: ReadonlySet<FilterOperator> = new Set([
  'greaterThan',
  'greaterThanOrEqual',
  'lesserThan',
  'lesserThanOrEqual',
]);

/**
 * Rejects values whose meaning differs between databases instead of letting a
 * driver interpret them (SQL `IN (NULL)` matches nothing; `NOT IN (NULL, …)`
 * matches nothing; `> NULL` is unknown). Use `equal: null` / `notEqual: null`.
 */
function assertPortable(field: string, operator: FilterOperator, value: unknown) {
  if (operator === 'in' || operator === 'notIn') {
    if (!Array.isArray(value)) throw new Error(`'${operator}' on '${field}' requires an array`);
    if (value.length > MAX_IN_VALUES) {
      throw new Error(`'${operator}' on '${field}' accepts at most ${MAX_IN_VALUES} values`);
    }
    if (value.some((item) => item === null || item === undefined)) {
      throw new Error(`'${operator}' on '${field}' must not contain null; use equal/notEqual: null`);
    }
  }
  if (RANGE_OPERATORS.has(operator) && value === null) {
    throw new Error(`'${operator}' on '${field}' does not accept null`);
  }
  if ((operator === 'startsWith' || operator === 'contains') && typeof value !== 'string') {
    throw new Error(`'${operator}' on '${field}' requires a string`);
  }
}

function fieldPredicates(field: string, condition: unknown): FilterPredicate[] {
  if (!isPlainObject(condition)) return [{ type: 'predicate', field, operator: 'equal', value: condition }];
  const predicates: FilterPredicate[] = [];
  for (const [operator, value] of Object.entries(condition)) {
    if (!OPERATORS.has(operator)) {
      throw new Error(`unsupported filter operator '${operator}' on field '${field}'`);
    }
    if (value === undefined) continue;
    assertPortable(field, operator as FilterOperator, value);
    predicates.push({ type: 'predicate', field, operator: operator as FilterOperator, value });
  }
  return predicates;
}

/** Parses a filter into an expression tree. The single source of filter semantics. */
export function normalizeFilter<T>(filter: Filter<T> = {}, depth = 0): FilterExpression {
  if (depth > MAX_FILTER_DEPTH) throw new Error(`filter nesting deeper than ${MAX_FILTER_DEPTH}`);
  const operands: FilterExpression[] = [];
  for (const [key, condition] of Object.entries(filter as Record<string, unknown>)) {
    if (condition === undefined) continue;
    if (LOGICAL_KEYS.has(key)) {
      const children = (condition as Filter<T>[]).map((child) => normalizeFilter(child, depth + 1));
      operands.push({ type: key as 'and' | 'or', operands: children });
    } else {
      operands.push(...fieldPredicates(key, condition));
    }
  }
  return { type: 'and', operands };
}

/** Escapes regex metacharacters so `startsWith`/`contains` are always literal. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Escapes LIKE wildcards (`%`, `_`) and the escape character. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

// ---- in-memory evaluation (shared by InMemoryRepository) -------------------

export function valuesEqual(a: unknown, b: unknown): boolean {
  if (b === null || b === undefined) return a === null || a === undefined;
  if (a instanceof ObjectId && b instanceof ObjectId) return a.equals(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

/**
 * Sort order shared by every driver: missing/null values first, then Dates and
 * numbers by value, ObjectIds by bytes, strings by code unit (= MongoDB binary
 * order = PostgreSQL `COLLATE "C"` for ASCII text).
 */
export function compareValues(a: unknown, b: unknown): number {
  const aMissing = a === null || a === undefined;
  const bMissing = b === null || b === undefined;
  if (aMissing || bMissing) return aMissing === bMissing ? 0 : aMissing ? -1 : 1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (a instanceof ObjectId && b instanceof ObjectId) return a.compare(b);
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const [x, y] = [String(a), String(b)];
  return x < y ? -1 : x > y ? 1 : 0;
}

export function matchesPredicate(value: unknown, { operator, value: operand }: FilterPredicate): boolean {
  const present = value !== null && value !== undefined;
  switch (operator) {
    case 'equal':
      return valuesEqual(value, operand);
    case 'notEqual':
      return !valuesEqual(value, operand);
    case 'in':
      return (operand as unknown[]).some((v) => valuesEqual(value, v));
    case 'notIn':
      return !(operand as unknown[]).some((v) => valuesEqual(value, v));
    case 'greaterThan':
      return present && compareValues(value, operand) > 0;
    case 'greaterThanOrEqual':
      return present && compareValues(value, operand) >= 0;
    case 'lesserThan':
      return present && compareValues(value, operand) < 0;
    case 'lesserThanOrEqual':
      return present && compareValues(value, operand) <= 0;
    case 'startsWith':
      return typeof value === 'string' && value.startsWith(String(operand));
    case 'contains':
      return typeof value === 'string' && value.toLowerCase().includes(String(operand).toLowerCase());
  }
}

export function matchesExpression(item: Record<string, unknown>, expression: FilterExpression): boolean {
  switch (expression.type) {
    case 'predicate':
      return matchesPredicate(item[expression.field], expression);
    case 'and':
      return expression.operands.every((operand) => matchesExpression(item, operand));
    case 'or':
      return expression.operands.some((operand) => matchesExpression(item, operand));
  }
}
