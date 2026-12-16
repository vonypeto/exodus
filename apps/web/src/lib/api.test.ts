import { afterEach, describe, expect, test, vi } from 'vitest';
import { api, ApiError } from './api';
import { session } from './session';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('api', () => {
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

  test('a failed refresh signs out and surfaces the error', async () => {
    session.set({ accessToken: 'expired', refreshToken: 'revoked' });
    vi.stubGlobal('fetch', vi.fn(async () => json(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'invalid refresh token' } })));

    await expect(api('/account/accounts/me')).rejects.toBeInstanceOf(ApiError);
    expect(session.get()).toBeNull();
  });

  test('maps the services error body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(409, { error: { code: 'IDENTITY_TAKEN', message: 'email or username already registered' } })));

    await expect(api('/account/accounts/register', { method: 'POST' })).rejects.toMatchObject({
      status: 409,
      code: 'IDENTITY_TAKEN',
      message: 'email or username already registered',
    });
  });
});
