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

async function toApiError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => ({}));
  const message = body.error?.message ?? [body.message].flat().join(', ') ?? response.statusText;
  return new ApiError(response.status, body.error?.code ?? 'HTTP_ERROR', message || response.statusText);
}

let refreshing: Promise<boolean> | null = null;

/** One refresh at a time: parallel 401s wait for the same rotation (reusing a refresh token revokes the session). */
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = session.get()?.refreshToken;
    if (!refreshToken) return false;
    const response = await fetch('/api/auth/auth/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) {
      session.clear();
      return false;
    }
    session.set((await response.json()) as Tokens);
    return true;
  })().finally(() => (refreshing = null));
  return refreshing;
}

/** Calls `/api/<service>/<path>` with the access token; on 401 refreshes once and retries. */
export async function api<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const token = session.get()?.accessToken;
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (response.status === 401 && token && !retried && (await refresh())) return api<T>(path, init, true);
  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}
