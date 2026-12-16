import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test, vi } from 'vitest';
import { LiveStatus } from '@/components/live-status';
import { PageError } from '@/components/route-states';
import { requireAdmin } from '@/features/backoffice/require-admin';
import { ApiError } from '@/lib/api';
import { session } from '@/lib/session';
import type { RouterContext } from '@/routes/__root';
import { account, callsTo, json, mockApi, renderApp, signInAs } from './helpers/render-app';

test('status messages mount empty, then get their text, so screen readers announce them', async () => {
  // Server markup is the first render, before effects: the live region exists but is still empty.
  expect(renderToStaticMarkup(<LiveStatus>Loading…</LiveStatus>)).toBe('<span role="status"></span>');
  render(<LiveStatus>Loading…</LiveStatus>);
  expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
});

describe('app shell', () => {
  test('an unknown address shows a not-found page with a way home', async () => {
    renderApp('/no-such-page');

    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
    expect(document.title).toBe('Page not found · Exodus');
  });

  test('each page has one h1 and its own tab title', async () => {
    renderApp('/register');

    expect(await screen.findByRole('heading', { level: 1, name: 'Create an account' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Create an account · Exodus');
  });

  test('focus moves to the new page heading after navigation, not on the first page', async () => {
    renderApp('/login');
    const signIn = await screen.findByRole('heading', { level: 1, name: 'Sign in' });
    expect(signIn).not.toHaveFocus();

    await userEvent.click(screen.getByRole('link', { name: 'Create one' }));

    const register = await screen.findByRole('heading', { level: 1, name: 'Create an account' });
    await waitFor(() => expect(register).toHaveFocus());
  });

  test('an error no page handled shows a title, the error in plain words and Try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const root = createRootRoute({
      component: () => {
        throw new ApiError(503, 'HTTP_ERROR', 'Service Unavailable');
      },
    });
    render(<RouterProvider router={createRouter({ routeTree: root, history: createMemoryHistory(), defaultErrorComponent: PageError })} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('The server had a problem. Try again in a moment.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('guards and session', () => {
  test('a signed-in user who opens /login or /register is sent home', async () => {
    for (const path of ['/login', '/register']) {
      signInAs(['MEMBER']);
      mockApi({ 'GET /api/account/accounts/me': () => json(200, account()) });

      const router = renderApp(path);

      expect(await screen.findByRole('heading', { level: 1, name: 'Your account' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/account');
      cleanup();
    }
  });

  test('backoffice guard: visitor to /login; member or flag off to /account; admin with the flag allowed', () => {
    const context = (flags: string[]) => ({ queryClient: undefined as never, config: { featureFlags: new Set(flags) } }) as RouterContext;
    const target = (roles: string[] | null, flags: string[]) => {
      vi.spyOn(session, 'user').mockReturnValue(roles && { id: 'u', roles });
      try {
        requireAdmin(context(flags), 'admin-accounts');
        return 'allowed';
      } catch (error) {
        return (error as { options?: { to?: string } }).options?.to;
      }
    };

    expect(target(null, ['admin-accounts'])).toBe('/login');
    expect(target(['MEMBER'], ['admin-accounts'])).toBe('/account');
    expect(target(['ADMIN'], [])).toBe('/account');
    expect(target(['ADMIN'], ['admin-accounts'])).toBe('allowed');
  });

  test('sign out with an expired token goes straight to /login, without a refresh', async () => {
    signInAs(['MEMBER']);
    const fetchMock = mockApi({
      'GET /api/account/accounts/me': () => json(200, account()),
      'POST /api/auth/auth/logout': () => json(401, {}),
      'POST /api/auth/auth/refresh': () => json(401, {}),
    });
    const router = renderApp('/account');
    await screen.findByLabelText('First name');

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({});
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/auth/auth/refresh')).toHaveLength(0);
    expect(session.get()).toBeNull();
  });

  test('a refresh refused because the account was disabled opens /login saying so', async () => {
    signInAs(['MEMBER']);
    mockApi({
      'GET /api/account/accounts/me': () => json(401, {}),
      'POST /api/auth/auth/refresh': () => json(403, { error: { code: 'ACCOUNT_DISABLED', message: 'account is disabled' } }),
    });

    renderApp('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('This account is disabled. Contact an administrator.');
    expect(session.get()).toBeNull();
  });

  test('a failed token refresh clears the session and opens /login with a message', async () => {
    signInAs(['MEMBER']);
    mockApi({
      'GET /api/account/accounts/me': () => json(401, {}),
      'POST /api/auth/auth/refresh': () => json(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'invalid refresh token' } }),
    });

    const router = renderApp('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended. Sign in again.');
    expect(session.get()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });
});
