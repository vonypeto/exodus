import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Link, Outlet, useRouter, useRouterState } from '@tanstack/react-router';
import { NotFound } from '@/components/route-states';
import { Button } from '@/components/ui/button';
import { signOut } from '@/features/auth/auth-api';
import type { RuntimeConfig } from '@/lib/config';
import { session } from '@/lib/session';

export type RouterContext = { queryClient: QueryClient; config: RuntimeConfig };

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  const router = useRouter();
  // Re-render on navigation so the header follows sign-in and sign-out.
  useRouterState({ select: (state) => state.location.pathname });
  const { config } = Route.useRouteContext();
  const user = session.user();
  const admin = user?.roles.includes('ADMIN') ?? false;

  async function logout() {
    await signOut();
    // Leave the page first, so its queries are not refetched without a session, then drop cached data.
    await router.navigate({ to: '/login' });
    router.options.context.queryClient.clear();
  }

  return (
    <div className="min-h-screen">
      <header className="border-b bg-background">
        <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
          <Link to="/" className="font-semibold">
            Exodus
          </Link>
          {user && (
            <Link to="/account" className="text-muted-foreground [&.active]:text-foreground">
              Account
            </Link>
          )}
          {admin && config.featureFlags.has('admin-accounts') && (
            <Link to="/backoffice/accounts" className="text-muted-foreground [&.active]:text-foreground">
              Backoffice
            </Link>
          )}
          {admin && config.featureFlags.has('admin-reports') && (
            <Link to="/backoffice/reports" className="text-muted-foreground [&.active]:text-foreground">
              Reports
            </Link>
          )}
          <div className="ml-auto">
            {user ? (
              <Button variant="ghost" size="sm" onClick={logout}>
                Sign out
              </Button>
            ) : (
              <Link to="/login" className="text-muted-foreground">
                Sign in
              </Link>
            )}
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
