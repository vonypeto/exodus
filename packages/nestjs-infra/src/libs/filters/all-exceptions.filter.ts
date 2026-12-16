import { ArgumentsHost, Catch, HttpStatus, Logger, Provider } from '@nestjs/common';
import { APP_FILTER, BaseExceptionFilter } from '@nestjs/core';
import { DomainError, DomainErrorKind } from '@exodus/common';
import { DuplicateKeyError, InvalidCursorError } from '@exodus/repository';

/** One place that turns a domain error kind into an HTTP status (Open/Closed: new errors need no change here). */
export const DOMAIN_ERROR_HTTP_STATUS: Record<DomainErrorKind, HttpStatus> = {
  [DomainErrorKind.Invalid]: HttpStatus.BAD_REQUEST,
  [DomainErrorKind.Unauthorized]: HttpStatus.UNAUTHORIZED,
  [DomainErrorKind.Forbidden]: HttpStatus.FORBIDDEN,
  [DomainErrorKind.NotFound]: HttpStatus.NOT_FOUND,
  [DomainErrorKind.Conflict]: HttpStatus.CONFLICT,
  [DomainErrorKind.Gone]: HttpStatus.GONE,
  [DomainErrorKind.TooManyRequests]: HttpStatus.TOO_MANY_REQUESTS,
  [DomainErrorKind.Unavailable]: HttpStatus.SERVICE_UNAVAILABLE,
};

/** Error body shape for every domain error. */
export type ErrorResponseBody = { error: { code: string; message: string } };

const SERVER_ERROR_THRESHOLD = 500;

/**
 * Global HTTP exception filter (registered with `APP_FILTER`, see
 * `AllExceptionsFilterProvider`):
 *
 * - `DomainError`        → mapped status, `{ error: { code, message } }`, extra headers
 * - `DuplicateKeyError`  → 409 `RESOURCE_ALREADY_EXISTS` (unique index race)
 * - `InvalidCursorError` → 400 `INVALID_CURSOR`
 * - `HttpException`      → Nest's default body (e.g. validation messages)
 * - anything else        → 500 without internals, logged by Nest
 */
@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  override catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') return super.catch(exception, host);

    if (exception instanceof DomainError) {
      return this.reply(host, DOMAIN_ERROR_HTTP_STATUS[exception.kind], exception.code, exception.message, exception.headers);
    }
    if (exception instanceof DuplicateKeyError) {
      return this.reply(host, HttpStatus.CONFLICT, 'RESOURCE_ALREADY_EXISTS', 'resource already exists');
    }
    if (exception instanceof InvalidCursorError) {
      return this.reply(host, HttpStatus.BAD_REQUEST, 'INVALID_CURSOR', exception.message);
    }
    return super.catch(exception, host);
  }

  private reply(
    host: ArgumentsHost,
    status: HttpStatus,
    code: string,
    message: string,
    headers: Record<string, string> = {}
  ) {
    const adapter = this.httpAdapterHost?.httpAdapter ?? this.applicationRef;
    if (!adapter) throw new Error('AllExceptionsFilter: HTTP adapter unavailable');
    if (status >= SERVER_ERROR_THRESHOLD) this.logger.warn(`${code}: ${message}`);

    const response = host.switchToHttp().getResponse();
    for (const [name, value] of Object.entries(headers)) adapter.setHeader(response, name, value);
    const body: ErrorResponseBody = { error: { code, message } };
    adapter.reply(response, body, status);
  }
}

/** Add to an HTTP entry module's `providers`. */
export const AllExceptionsFilterProvider: Provider = {
  provide: APP_FILTER,
  useClass: AllExceptionsFilter,
};
