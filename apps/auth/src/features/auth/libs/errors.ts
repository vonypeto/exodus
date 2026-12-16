/** Domain errors raised by `AuthService`; mapped to HTTP codes by `AuthExceptionFilter`. */
export class InvalidCredentialsError extends Error {
  override readonly name = 'InvalidCredentialsError';
  constructor() {
    super('invalid credentials');
  }
}

export class IdentityTakenError extends Error {
  override readonly name = 'IdentityTakenError';
  constructor() {
    super('email or username already registered');
  }
}

export class AccountDisabledError extends Error {
  override readonly name = 'AccountDisabledError';
  constructor() {
    super('account is disabled');
  }
}

export class InvalidRefreshTokenError extends Error {
  override readonly name = 'InvalidRefreshTokenError';
  constructor() {
    super('invalid refresh token');
  }
}

export class TooManyAttemptsError extends Error {
  override readonly name = 'TooManyAttemptsError';
  constructor(readonly retryAfterSeconds: number) {
    super('too many attempts, try again later');
  }
}

export class AccountServiceUnavailableError extends Error {
  override readonly name = 'AccountServiceUnavailableError';
  constructor(options?: { cause?: unknown }) {
    super('account service unavailable', options);
  }
}
