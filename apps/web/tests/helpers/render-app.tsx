import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { session } from '@/lib/session';
import type { Account, Connection } from '@/lib/types';
import { createAppRouter } from '@/router';

/** Renders the whole app (real routes, guards and layout) at `path`. */
export function renderApp(path: string, flags: string[] = []) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({
    queryClient,
    config: { featureFlags: new Set(flags) },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return router;
}

/** A session whose access token carries `roles` (the UI only reads the claims). */
export function signInAs(roles: string[]) {
  const claims = btoa(JSON.stringify({ sub: 'me', roles })).replace(/=+$/, '');
  session.set({ accessToken: `header.${claims}.signature`, refreshToken: 'refresh-1' });
}

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type Handler = (body: any, url: URL) => Response | Promise<Response>;

/** Stubs `fetch` with handlers keyed `'METHOD /api/path'`; anything else is a 404. */
export function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const handler = routes[`${init.method ?? 'GET'} ${url.pathname}`];
    return handler ? handler(init.body ? JSON.parse(String(init.body)) : undefined, url) : json(404, {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The calls `fetchMock` got for `'METHOD /api/path'`, with their parsed bodies and URLs. */
export function callsTo(fetchMock: ReturnType<typeof mockApi>, route: string) {
  return fetchMock.mock.calls
    .map(([input, init = {}]) => ({ url: new URL(input, 'http://localhost'), init }))
    .filter(({ url, init }) => `${init.method ?? 'GET'} ${url.pathname}` === route)
    .map(({ url, init }) => ({ url, body: init.body ? JSON.parse(String(init.body)) : undefined }));
}

export function account(overrides: Partial<Account> = {}): Account {
  return {
    id: 'a1',
    email: 'ada@example.com',
    username: 'ada',
    roles: ['MEMBER'],
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

export function page<T extends { id: string }>(nodes: T[]): Connection<T> {
  return { edges: nodes.map((node) => ({ node, cursor: node.id })), pageInfo: { hasNextPage: false, endCursor: null } };
}
