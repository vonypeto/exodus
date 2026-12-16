import { describe, expect, test, vi } from 'vitest';
import { api, ApiError, errorMessage, NetworkError, onSessionEnded, retryQuery } from '@/lib/api';
import { parseFeatureFlags } from '@/lib/config';
import { formatChanges } from '@/lib/labels';
import { session } from '@/lib/session';
import { json } from './helpers/render-app';

describe('api', () => {
  test('a refresh that fails for another reason (5xx) keeps the session and surfaces the error', async () => {
    session.set({ accessToken: 'expired', refreshToken: 'refresh-1' });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/api/auth/auth/refresh' ? json(503, {}) : json(401, {}))));
    const ended = vi.fn();
    onSessionEnded(ended);

    await expect(api('/account/accounts/me')).rejects.toMatchObject({ status: 503 });
    expect(session.get()).toEqual({ accessToken: 'expired', refreshToken: 'refresh-1' });
    expect(ended).not.toHaveBeenCalled();
  });

  test('a refresh that cannot reach the server keeps the session and says to check the connection', async () => {
    session.set({ accessToken: 'expired', refreshToken: 'refresh-1' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url === '/api/auth/auth/refresh' ? Promise.reject(new TypeError('Failed to fetch')) : json(401, {})))
    );
    const ended = vi.fn();
    onSessionEnded(ended);

    const error = await api('/account/accounts/me').catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(NetworkError);
    expect(errorMessage(error)).toBe('Could not reach the server. Check your connection and try again.');
    expect(session.get()).toEqual({ accessToken: 'expired', refreshToken: 'refresh-1' });
    expect(ended).not.toHaveBeenCalled();
  });

  test('a refresh refused because the account is disabled ends the session with that reason', async () => {
    session.set({ accessToken: 'expired', refreshToken: 'refresh-1' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/auth/auth/refresh' ? json(403, { error: { code: 'ACCOUNT_DISABLED', message: 'account is disabled' } }) : json(401, {})
      )
    );
    const ended = vi.fn();
    onSessionEnded(ended);

    await expect(api('/account/accounts/me')).rejects.toMatchObject({ status: 401 });
    expect(session.get()).toBeNull();
    expect(ended).toHaveBeenCalledWith('disabled');
  });

  test('a 401 that arrives after another request refreshed retries with the new token, without a second refresh', async () => {
    session.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      if (url === '/api/auth/auth/refresh') return json(200, { accessToken: 'access-2', refreshToken: 'refresh-2' });
      const auth = (init.headers as Record<string, string>)['authorization'];
      if (auth === 'Bearer access-2') return json(200, { ok: true });
      // The slow request answers only once the other one has refreshed.
      if (url === '/api/slow') while (session.get()?.accessToken !== 'access-2') await new Promise((resolve) => setTimeout(resolve, 1));
      return json(401, {});
    });
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([api('/slow'), api('/fast')]);

    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/auth/refresh')).toHaveLength(1);
  });

  test('queries retry only network failures and server errors', () => {
    expect(retryQuery(0, new NetworkError('offline'))).toBe(true);
    expect(retryQuery(0, new ApiError(503, 'HTTP_ERROR', 'unavailable'))).toBe(true);
    expect(retryQuery(1, new ApiError(503, 'HTTP_ERROR', 'unavailable'))).toBe(false);
    expect(retryQuery(0, new ApiError(404, 'HTTP_ERROR', 'not found'))).toBe(false);
    expect(retryQuery(0, new TypeError('bug'))).toBe(false);
  });

  test('sends the access token', async () => {
    session.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    const fetchMock = vi.fn(async () => json(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await api('/account/accounts/me');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/account/accounts/me',
      expect.objectContaining({ headers: expect.objectContaining({ authorization: 'Bearer access-1' }) })
    );
  });

  test('on 401 refreshes once, even for parallel requests, and retries with the new token', async () => {
    session.set({ accessToken: 'expired', refreshToken: 'refresh-1' });
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      if (url === '/api/auth/auth/refresh') return json(200, { accessToken: 'access-2', refreshToken: 'refresh-2' });
      const auth = (init.headers as Record<string, string>)['authorization'];
      return auth === 'Bearer access-2' ? json(200, { ok: true }) : json(401, {});
    });
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([api('/account/accounts/me'), api('/auth/auth/me')]);

    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/auth/refresh')).toHaveLength(1);
    expect(session.get()).toEqual({ accessToken: 'access-2', refreshToken: 'refresh-2' });
  });

  test('a failed refresh signs out, reports the ended session once and surfaces the error', async () => {
    session.set({ accessToken: 'expired', refreshToken: 'revoked' });
    vi.stubGlobal('fetch', vi.fn(async () => json(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'invalid refresh token' } })));
    const ended = vi.fn();
    onSessionEnded(ended);

    const results = await Promise.allSettled([api('/account/accounts/me'), api('/auth/auth/me')]);

    expect(results.map((result) => result.status === 'rejected' && result.reason instanceof ApiError)).toEqual([true, true]);
    expect(session.get()).toBeNull();
    expect(ended).toHaveBeenCalledTimes(1);
  });

  test('a 401 without a session (wrong password) does not report an ended session', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'invalid credentials' } })));
    const ended = vi.fn();
    onSessionEnded(ended);

    await expect(api('/auth/auth/login', { method: 'POST' })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(ended).not.toHaveBeenCalled();
  });
});

describe('errorMessage', () => {
  test('known error codes and an invalid phone number become plain sentences', () => {
    expect(errorMessage(new ApiError(401, 'INVALID_CREDENTIALS', 'invalid credentials'))).toBe('Wrong email, username or password.');
    expect(errorMessage(new ApiError(409, 'IDENTITY_TAKEN', 'email or username already registered'))).toBe(
      'That email or username is already registered.'
    );
    expect(errorMessage(new ApiError(403, 'ACCOUNT_DISABLED', 'account is disabled'))).toBe('This account is disabled. Contact an administrator.');
    expect(errorMessage(new ApiError(429, 'TOO_MANY_ATTEMPTS', 'too many attempts, try again later'))).toBe(
      'Too many attempts. Wait a few minutes and try again.'
    );
    expect(errorMessage(new ApiError(400, 'HTTP_ERROR', 'phoneNumber must be a valid phone number'))).toBe(
      'Enter the phone number in international format, starting with + and the country code.'
    );
  });

  test('anything else by status or kind, never the raw server text', () => {
    expect(errorMessage(new ApiError(400, 'HTTP_ERROR', 'property foo should not exist'))).toBe(
      'Some values were not accepted. Check them and try again.'
    );
    expect(errorMessage(new ApiError(403, 'HTTP_ERROR', 'Forbidden resource'))).toBe('You do not have access to this.');
    expect(errorMessage(new ApiError(409, 'HTTP_ERROR', 'Conflict'))).toBe('That already exists.');
    expect(errorMessage(new ApiError(409, 'RESOURCE_ALREADY_EXISTS', 'resource already exists'))).toBe(
      'That email or username is already registered.'
    );
    expect(errorMessage(new ApiError(503, 'HTTP_ERROR', 'Service Unavailable'))).toBe('The server had a problem. Try again in a moment.');
    expect(errorMessage(new Error('boom'))).toBe('Something went wrong. Try again.');
    // A bug in the page (render TypeError) is not a network problem.
    expect(errorMessage(new TypeError('Cannot convert undefined or null to object'))).toBe('Something went wrong. Try again.');
  });

  test('only a request that never reached the server says to check the connection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));

    const error = await api('/account/accounts/me').catch((cause: unknown) => cause);

    expect(errorMessage(error)).toBe('Could not reach the server. Check your connection and try again.');
  });
});

test('audit changes in words: status and role labels; nothing to show is "—"', () => {
  expect(formatChanges({ email: 'grace@example.com', roles: ['MEMBER', 'ADMIN'] })).toBe('Email: grace@example.com · Roles: Member, Admin');
  expect(formatChanges(undefined)).toBe('—');
});

test('feature flags: comma-separated, trimmed, empty entries ignored, unset means none', () => {
  expect([...parseFeatureFlags(' admin-accounts, ,beta ')]).toEqual(['admin-accounts', 'beta']);
  expect(parseFeatureFlags(undefined).size).toBe(0);
  expect(parseFeatureFlags('').size).toBe(0);
});
