import { session, type Tokens } from './session';

/** The services' error body: `{ error: { code, message } }` (validation errors: `{ message: string[] }`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

/** The request never got a response (offline, DNS, connection refused): `fetch` itself rejected. */
export class NetworkError extends Error {}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (cause) {
    throw new NetworkError('network request failed', { cause });
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => ({}));
  const message = body.error?.message ?? [body.message].flat().join(', ') ?? response.statusText;
  return new ApiError(response.status, body.error?.code ?? 'HTTP_ERROR', message || response.statusText);
}

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Wrong email, username or password.',
  ACCOUNT_DISABLED: 'This account is disabled. Contact an administrator.',
  TOO_MANY_ATTEMPTS: 'Too many attempts. Wait a few minutes and try again.',
  IDENTITY_TAKEN: 'That email or username is already registered.',
  ACCOUNT_ALREADY_EXISTS: 'That email or username is already registered.',
  RESOURCE_ALREADY_EXISTS: 'That email or username is already registered.',
  ACCOUNT_NOT_FOUND: 'This account no longer exists.',
  ACCOUNT_DELETED: 'This account has been deleted.',
  INVALID_REFRESH_TOKEN: 'Your session has ended. Sign in again.',
  INVALID_CURSOR: 'The list has changed. Reload the page.',
  // Set by registerAndSignIn (features/auth/auth-api.ts).
  SIGN_IN_PENDING: 'Your account was created, but you cannot sign in just yet. Sign in again in a minute.',
};

const BY_STATUS: Record<number, string> = {
  400: 'Some values were not accepted. Check them and try again.',
  401: 'Your session has ended. Sign in again.',
  403: 'You do not have access to this.',
  404: 'We could not find that.',
  409: 'That already exists.',
  429: MESSAGES['TOO_MANY_ATTEMPTS']!,
};

/** TanStack Query `retry`: one more try for a network failure or a server error, never for a 4xx or a bug. */
export function retryQuery(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && (error instanceof NetworkError || (error instanceof ApiError && error.status >= 500));
}

/** What to show for an error: a plain sentence per known code or status, never the server's raw text. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const known = MESSAGES[error.code];
    if (known) return known;
    if (error.status === 400 && error.message.includes('phoneNumber')) {
      return 'Enter the phone number in international format, starting with + and the country code.';
    }
    if (error.status >= 500) return 'The server had a problem. Try again in a moment.';
    const byStatus = BY_STATUS[error.status];
    if (byStatus) return byStatus;
  }
  if (error instanceof NetworkError) return 'Could not reach the server. Check your connection and try again.';
  return 'Something went wrong. Try again.';
}

/** Why a session ended: the refresh token was refused, or the account was disabled meanwhile. */
export type SessionEndReason = 'expired' | 'disabled';

let sessionEnded: (reason: SessionEndReason) => void = () => {};

/** Called once when the token refresh fails and the session is cleared (the app opens `/login`). */
export function onSessionEnded(handler: (reason: SessionEndReason) => void) {
  sessionEnded = handler;
}

let refreshing: Promise<boolean> | null = null;

/** Refresh answers that mean the session is over; anything else (5xx, 429) keeps it and throws. */
const SESSION_OVER = new Set([400, 401, 403]);

/** One refresh at a time: parallel 401s wait for the same rotation (reusing a refresh token revokes the session). */
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = session.get()?.refreshToken;
    const response = refreshToken
      ? await send('/api/auth/auth/refresh', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        })
      : null;
    if (response?.ok) {
      session.set((await response.json()) as Tokens);
      return true;
    }
    const refused = response && (await toApiError(response));
    if (refused && !SESSION_OVER.has(refused.status)) throw refused;
    session.clear();
    sessionEnded(refused?.code === 'ACCOUNT_DISABLED' ? 'disabled' : 'expired');
    return false;
  })().finally(() => (refreshing = null));
  return refreshing;
}

/**
 * Calls `/api/<service>/<path>` with the access token. On a 401 it retries once: with the current token if
 * another request refreshed meanwhile, else after a refresh shared by parallel requests. `refresh: false`
 * skips that (sign out).
 */
export async function api<T>(path: string, init: RequestInit = {}, { refresh: mayRefresh = true } = {}): Promise<T> {
  const token = session.get()?.accessToken;
  const response = await send(`/api${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (response.status === 401 && token && mayRefresh) {
    const current = session.get()?.accessToken;
    // Refreshed by another request while this one was in flight: retry; ended meanwhile: fall through.
    if (current !== token) {
      if (current) return api<T>(path, init, { refresh: false });
    } else if (await refresh()) return api<T>(path, init, { refresh: false });
  }
  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}
