/**
 * What went wrong, independent of transport. The HTTP layer maps each kind to
 * a status code (`AllExceptionsFilter` in `@exodus/nestjs-infra`); an RPC or
 * GraphQL layer can map the same kinds its own way.
 */
export const DomainErrorKind = {
  Invalid: 'INVALID',
  Unauthorized: 'UNAUTHORIZED',
  Forbidden: 'FORBIDDEN',
  NotFound: 'NOT_FOUND',
  Conflict: 'CONFLICT',
  Gone: 'GONE',
  TooManyRequests: 'TOO_MANY_REQUESTS',
  Unavailable: 'UNAVAILABLE',
} as const;

export type DomainErrorKind = (typeof DomainErrorKind)[keyof typeof DomainErrorKind];

export type DomainErrorOptions = {
  cause?: unknown;
  /** Extra response headers, e.g. `Retry-After`. */
  headers?: Record<string, string>;
};

/**
 * Base class for every business error. Features throw subclasses; they never
 * import HTTP exceptions. `code` is stable and safe to show to clients;
 * `message` must never contain secrets or personal data.
 *
 * @example
 * export class AccountNotFoundError extends DomainError {
 *   constructor() { super(DomainErrorKind.NotFound, 'ACCOUNT_NOT_FOUND', 'account not found'); }
 * }
 */
export abstract class DomainError extends Error {
  readonly headers: Record<string, string>;

  protected constructor(
    readonly kind: DomainErrorKind,
    readonly code: string,
    message: string,
    options: DomainErrorOptions = {}
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    this.headers = options.headers ?? {};
  }
}
