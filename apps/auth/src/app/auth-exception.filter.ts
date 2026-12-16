import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import {
  AccountDisabledError,
  AccountServiceUnavailableError,
  IdentityTakenError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  TooManyAttemptsError,
} from '../features/auth/libs/errors';

/** Translates auth domain errors into HTTP responses (keeps `AuthService` HTTP-free). */
@Catch(
  InvalidCredentialsError,
  IdentityTakenError,
  AccountDisabledError,
  InvalidRefreshTokenError,
  TooManyAttemptsError,
  AccountServiceUnavailableError
)
export class AuthExceptionFilter extends BaseExceptionFilter {
  override catch(exception: Error, host: ArgumentsHost) {
    super.catch(this.toHttp(exception, host), host);
  }

  private toHttp(exception: Error, host: ArgumentsHost): HttpException {
    if (exception instanceof InvalidCredentialsError || exception instanceof InvalidRefreshTokenError) {
      return new UnauthorizedException(exception.message);
    }
    if (exception instanceof IdentityTakenError) return new ConflictException(exception.message);
    if (exception instanceof AccountDisabledError) return new ForbiddenException(exception.message);
    if (exception instanceof TooManyAttemptsError) {
      host.switchToHttp().getResponse<Response>().setHeader('Retry-After', exception.retryAfterSeconds);
      return new HttpException(exception.message, HttpStatus.TOO_MANY_REQUESTS);
    }
    return new ServiceUnavailableException(exception.message);
  }
}
