import { inspect } from 'util';

/** Keys whose values are never written to logs (matched case-insensitively, anywhere in the key path). */
const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|private[-_]?key|hash/i;
export const REDACTED = '[redacted]';
const MAX_DEPTH = 5;

type Fields = Record<string, unknown>;

function isPlainObject(value: unknown): value is Fields {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Values with a meaningful `toString()` (ObjectId, Decimal, URL, Buffer-backed ids). */
function hasCustomToString(value: object): boolean {
  return typeof (value as { toString?: unknown }).toString === 'function' &&
    (value as object).toString !== Object.prototype.toString;
}

function serializeError(error: Error): Fields {
  const code = (error as { code?: unknown }).code;
  return { name: error.name, message: error.message, ...(code !== undefined ? { code } : {}), stack: error.stack };
}

/** One scalar per key; nested objects become dotted keys (`user.id=…`), secrets are redacted. */
export function flatten(data: Fields, prefix = '', depth = 0): Fields {
  const out: Fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (SENSITIVE_KEY.test(key)) {
      out[path] = REDACTED;
    } else if (value instanceof Error) {
      Object.assign(out, flatten(serializeError(value), path, depth + 1));
    } else if (isPlainObject(value) && depth < MAX_DEPTH) {
      Object.assign(out, flatten(value, path, depth + 1));
    } else {
      out[path] = value;
    }
  }
  return out;
}

function scalar(value: unknown): string {
  if (value === null || ['boolean', 'number', 'bigint'].includes(typeof value)) return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && hasCustomToString(value as object)) return String(value);
  return inspect(value, { breakLength: Infinity, depth: 2 });
}

/** `message: key=value key="quoted value"` (logfmt-style, one line). */
export function formatText(message: string, data?: Fields): string {
  if (!data) return message;
  const pairs = Object.entries(flatten(data)).map(([key, value]) => {
    const text = scalar(value);
    return /[\s"=]/.test(text) || text === ''
      ? `${key}="${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`
      : `${key}=${text}`;
  });
  return pairs.length > 0 ? `${message}: ${pairs.join(' ')}` : message;
}

/** One JSON object per line for log aggregation; values keep their JSON types where possible. */
export function formatJson(entry: { time: Date; level: string; contexts: string[]; message: string; data?: Fields }): string {
  const fields = entry.data ? flatten(entry.data) : {};
  const plain = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      value === null || ['boolean', 'number', 'string'].includes(typeof value) ? value : scalar(value),
    ])
  );
  return JSON.stringify({
    time: entry.time.toISOString(),
    level: entry.level,
    context: entry.contexts.join(','),
    message: entry.message,
    ...plain,
  });
}
