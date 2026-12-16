/** Domain errors raised by the Account aggregate; mapped to HTTP codes by controllers. */
export class AccountAlreadyExistsError extends Error {
  override readonly name = 'AccountAlreadyExistsError';
}

export class AccountNotFoundError extends Error {
  override readonly name = 'AccountNotFoundError';
}

export class AccountDeletedError extends Error {
  override readonly name = 'AccountDeletedError';
}
