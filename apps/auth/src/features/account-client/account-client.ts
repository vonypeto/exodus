import { backOff } from 'exponential-backoff';
import { INTERNAL_API_KEY_HEADER } from '@exodus/auth-guard';
import { ObjectId } from '@exodus/object-id';
import {
  DEFAULT_ACCOUNT_CLIENT_ATTEMPTS as DEFAULT_ATTEMPTS,
  DEFAULT_ACCOUNT_CLIENT_TIMEOUT_MS as DEFAULT_TIMEOUT_MS,
} from './libs/config';
import type { HttpAccountClientOptions } from './libs/config';

export type CreateAccountRequest = { id: ObjectId; email: string; username: string };

/** What the auth service needs from the account service (DIP: easy to fake in tests). */
export interface AccountClient {
  /** Idempotent on `id`. */
  createMemberAccount(request: CreateAccountRequest): Promise<void>;
}

class RetryableError extends Error {}

/** The only parts of the fetch response this client reads. */
type HttpStatusLike = { ok: boolean; status: number };

const HTTP_SERVER_ERROR = 500;

/** Calls `POST {ACCOUNT_SERVICE_URL}/internal/accounts` with timeout + retry. */
export class HttpAccountClient implements AccountClient {
  constructor(private readonly options: HttpAccountClientOptions) {}

  async createMemberAccount(request: CreateAccountRequest): Promise<void> {
    await backOff(() => this.post(request), {
      numOfAttempts: this.options.attempts ?? DEFAULT_ATTEMPTS,
      startingDelay: 200,
      timeMultiple: 2,
      jitter: 'full',
      retry: (error) => error instanceof RetryableError,
    });
  }

  private async post(request: CreateAccountRequest): Promise<void> {
    let response: HttpStatusLike;
    try {
      // Node's fetch; typed loosely because a dependency declares DOM-like globals.
      response = <HttpStatusLike>(<unknown>await fetch(`${this.options.baseUrl}/internal/accounts`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [INTERNAL_API_KEY_HEADER]: this.options.internalApiKey,
        },
        body: JSON.stringify({
          id: request.id.toString(),
          email: request.email,
          username: request.username,
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      }));
    } catch (error) {
      // Network error or timeout: safe to retry because the call is idempotent on `id`.
      throw new RetryableError('account service unreachable', { cause: error });
    }

    if (response.status >= HTTP_SERVER_ERROR) {
      throw new RetryableError(`account service error: status=${response.status}`);
    }
    if (!response.ok) {
      throw new Error(`account service rejected request: status=${response.status}`);
    }
  }
}
