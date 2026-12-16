import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  INestApplication,
  Injectable,
  NestInterceptor,
  PipeTransform,
  ValidationPipe,
} from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { ValidateBy, ValidationOptions, buildMessage } from 'class-validator';
import helmet from 'helmet';
import type { Server } from 'http';
import { Observable, map } from 'rxjs';
import { ConfigService } from '@exodus/config';
import { ObjectId } from '@exodus/object-id';

const OBJECT_ID_BYTES = 16;

/**
 * Keep idle connections open longer than the load balancer does, so the LB never reuses a socket Node already closed (502s).
 */
export const HTTP_KEEP_ALIVE_TIMEOUT_MS = 35_000;
export const HTTP_HEADERS_TIMEOUT_MS = 40_000;

/** Comma-separated browser origins allowed to call the API, e.g. `https://app.example.com`. */
export const CORS_ORIGINS_CONFIG_KEY = 'CORS_ORIGINS';

/**
 * CORS is off unless origins are configured: the APIs use bearer tokens and
 * `/internal/*` must never be callable from a browser on another origin.
 */
export function corsOptions(origins: string | undefined): CorsOptions | undefined {
  const allowed = (origins ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return allowed.length > 0 ? { origin: allowed, credentials: false } : undefined;
}

/** True when `value` is a base58 ObjectId of exactly 16 bytes. */
export function isObjectIdString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    return ObjectId.from(value).buffer.length === OBJECT_ID_BYTES;
  } catch {
    return false;
  }
}

/** class-validator decorator: a base58 ObjectId of exactly 16 bytes. */
export function IsObjectIdString(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isObjectIdString',
      validator: {
        validate: (value) => isObjectIdString(value),
        defaultMessage: buildMessage((prefix) => `${prefix}$property must be a 16-byte base58 ObjectId`, options),
      },
    },
    options
  );
}

/** Parses a base58 route/query param into an ObjectId (400 on bad input; the input is not echoed). */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, ObjectId> {
  transform(value: string): ObjectId {
    if (!isObjectIdString(value)) throw new BadRequestException('invalid id');
    return ObjectId.from(value);
  }
}

/** Recursively turns ObjectId values into base58 strings in HTTP responses. */
export function serializeObjectIds(value: unknown): unknown {
  if (value instanceof ObjectId) return value.toString();
  if (value instanceof Date || Buffer.isBuffer(value)) return value;
  if (Array.isArray(value)) return value.map(serializeObjectIds);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, serializeObjectIds(item)])
    );
  }
  return value;
}

@Injectable()
export class ObjectIdSerializerInterceptor implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map(serializeObjectIds));
  }
}

/**
 * HTTP conventions shared by every service (and by the integration-test
 * fixtures, so tests run the same pipeline as production). Exception mapping
 * is registered per entry module with `AllExceptionsFilterProvider`.
 */
export function configureHttpApp(app: INestApplication) {
  app.use(helmet());
  const config = app.get(ConfigService, { strict: false });
  const cors = corsOptions(config.getString(CORS_ORIGINS_CONFIG_KEY, { optional: true }));
  if (cors) app.enableCors(cors);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );
  app.useGlobalInterceptors(new ObjectIdSerializerInterceptor());

  const server = app.getHttpAdapter().getHttpServer() as Server;
  server.keepAliveTimeout = HTTP_KEEP_ALIVE_TIMEOUT_MS;
  server.headersTimeout = HTTP_HEADERS_TIMEOUT_MS;
}
