import type { QueryClient } from '@tanstack/react-query';
import { createRouter, type RouterHistory } from '@tanstack/react-router';
import { focusPageTitle } from './components/page-title';
import { PageError, PageLoading } from './components/route-states';
import { onSessionEnded } from './lib/api';
import type { RuntimeConfig } from './lib/config';
import { routeTree } from './route-tree.gen';

/** The app's router (main.tsx; tests pass a memory history). */
export function createAppRouter({ queryClient, config, history }: { queryClient: QueryClient; config: RuntimeConfig; history?: RouterHistory }) {
  const router = createRouter({
    routeTree,
    context: { queryClient, config },
    defaultPreload: 'intent',
    defaultPendingComponent: PageLoading,
    defaultErrorComponent: PageError,
    ...(history ? { history } : {}),
  });

  // After a navigation (not the first page load), move focus to the new page's h1.
  router.subscribe('onRendered', ({ fromLocation, pathChanged }) => {
    if (fromLocation && pathChanged) focusPageTitle();
  });

  // The token refresh failed and the session is cleared: drop cached data and ask to sign in again.
  onSessionEnded((reason) => {
    queryClient.clear();
    void router.navigate({ to: '/login', search: { ended: reason } });
  });

  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
