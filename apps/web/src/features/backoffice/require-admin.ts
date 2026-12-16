import { redirect } from '@tanstack/react-router';
import type { RouterContext } from '@/routes/__root';
import { session } from '@/lib/session';

/** Backoffice routes: the signed-in user must be an admin and the page's feature flag must be on. */
export function requireAdmin(context: RouterContext, flag: string) {
  const user = session.user();
  if (!user) throw redirect({ to: '/login' });
  if (!user.roles.includes('ADMIN') || !context.config.featureFlags.has(flag)) throw redirect({ to: '/account' });
}
