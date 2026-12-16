import {
  ArgumentsHost,
  BadRequestException,
  CallHandler,
  PipeTransform,
  Catch,
  ConflictException,
  ExecutionContext,
  INestApplication,
  Injectable,
  NestInterceptor,
  ValidationPipe,
} from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { Observable, map } from 'rxjs';
import { ObjectId } from '@exodus/object-id';
import { DuplicateKeyError } from '@exodus/repository';

const OBJECT_ID_BYTES = 16;

/** Parses a base58 route/query param into an ObjectId (400 on bad input). */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, ObjectId> {
  transform(value: string): ObjectId {
    try {
      const id = ObjectId.from(value);
      if (id.buffer.length !== OBJECT_ID_BYTES) throw new Error('bad length');
      return id;
    } catch {
      throw new BadRequestException(`invalid id: ${value}`);
    }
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

/** Maps persistence errors that reach the HTTP layer to proper status codes. */
@Catch()
export class PersistenceExceptionFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof DuplicateKeyError) {
      return super.catch(new ConflictException('resource already exists'), host);
    }
    return super.catch(exception, host);
  }
}

/** Global HTTP conventions shared by every service. */
export function configureHttpApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );
  app.useGlobalInterceptors(new ObjectIdSerializerInterceptor());
  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new PersistenceExceptionFilter(httpAdapter));
  app.enableShutdownHooks();
}
