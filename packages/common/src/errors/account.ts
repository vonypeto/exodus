import { DomainError, DomainErrorKind } from './domain-error';

/** Domain errors raised by the Account aggregate and service (HTTP mapping: `AllExceptionsFilter` in `@exodus/nestjs-infra`). */
export class AccountAlreadyExistsError extends DomainError {
  constructor() {
    super(DomainErrorKind.Conflict, 'ACCOUNT_ALREADY_EXISTS', 'account already exists');
  }
}

export class AccountNotFoundError extends DomainError {
  constructor() {
    super(DomainErrorKind.NotFound, 'ACCOUNT_NOT_FOUND', 'account not found');
  }
}

export class AccountDeletedError extends DomainError {
  constructor() {
    super(DomainErrorKind.Gone, 'ACCOUNT_DELETED', 'account is deleted');
  }
}
