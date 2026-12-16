import { DomainError, DomainErrorKind } from './domain-error';

/** Domain errors raised by `AuthService` (HTTP mapping: `AllExceptionsFilter` in `@exodus/nestjs-infra`). */
export class InvalidCredentialsError extends DomainError {
  constructor() {
    super(DomainErrorKind.Unauthorized, 'INVALID_CREDENTIALS', 'invalid credentials');
  }
}

export class IdentityTakenError extends DomainError {
  constructor() {
    super(DomainErrorKind.Conflict, 'IDENTITY_TAKEN', 'email or username already registered');
  }
}

export class AccountDisabledError extends DomainError {
  constructor() {
    super(DomainErrorKind.Forbidden, 'ACCOUNT_DISABLED', 'account is disabled');
  }
}

export class InvalidRefreshTokenError extends DomainError {
  constructor() {
    super(DomainErrorKind.Unauthorized, 'INVALID_REFRESH_TOKEN', 'invalid refresh token');
  }
}

export class TooManyAttemptsError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super(DomainErrorKind.TooManyRequests, 'TOO_MANY_ATTEMPTS', 'too many attempts, try again later', {
      headers: { 'Retry-After': String(retryAfterSeconds) },
    });
  }
}

/** The registration event could not be published; the credential was removed so the user can retry. */
export class RegistrationUnavailableError extends DomainError {
  constructor(options?: { cause?: unknown }) {
    super(
      DomainErrorKind.Unavailable,
      'REGISTRATION_UNAVAILABLE',
      'registration is temporarily unavailable, try again',
      options
    );
  }
}
