import {
  ArgumentsHost,
  Catch,
  ConflictException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import {
  AccountAlreadyExistsError,
  AccountDeletedError,
  AccountNotFoundError,
} from '../features/account/libs/errors';

/** Translates account domain errors into HTTP responses (keeps services HTTP-free). */
@Catch(AccountAlreadyExistsError, AccountNotFoundError, AccountDeletedError)
export class AccountExceptionFilter extends BaseExceptionFilter {
  override catch(exception: Error, host: ArgumentsHost) {
    if (exception instanceof AccountAlreadyExistsError) {
      return super.catch(new ConflictException(exception.message), host);
    }
    if (exception instanceof AccountNotFoundError) {
      return super.catch(new NotFoundException(exception.message), host);
    }
    return super.catch(new GoneException(exception.message), host);
  }
}
