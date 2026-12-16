import { describe, expect, test, vi } from 'vitest';
import { session } from '@/lib/session';
import { requireAdmin } from '@/features/backoffice/require-admin';
import type { RouterContext } from '@/routes/__root';

function context(flags: string[]): RouterContext {
  return { queryClient: undefined as never, config: { featureFlags: new Set(flags) } } as RouterContext;
}

function redirectTarget(run: () => void): string | undefined {
  try {
    run();
    return undefined;
  } catch (error) {
    return (error as { options?: { to?: string } }).options?.to;
  }
}

describe('requireAdmin (backoffice guard)', () => {
  test('signed out: redirects to /login', () => {
    vi.spyOn(session, 'user').mockReturnValue(null);
    expect(redirectTarget(() => requireAdmin(context(['admin-accounts']), 'admin-accounts'))).toBe('/login');
  });

  test('a member: redirects to /account', () => {
    vi.spyOn(session, 'user').mockReturnValue({ id: 'm', roles: ['MEMBER'] } as never);
    expect(redirectTarget(() => requireAdmin(context(['admin-accounts']), 'admin-accounts'))).toBe('/account');
  });

  test('an admin with the flag off: redirects to /account', () => {
    vi.spyOn(session, 'user').mockReturnValue({ id: 'a', roles: ['ADMIN'] } as never);
    expect(redirectTarget(() => requireAdmin(context([]), 'admin-accounts'))).toBe('/account');
  });

  test('an admin with the flag on: allowed', () => {
    vi.spyOn(session, 'user').mockReturnValue({ id: 'a', roles: ['ADMIN'] } as never);
    expect(redirectTarget(() => requireAdmin(context(['admin-accounts']), 'admin-accounts'))).toBeUndefined();
  });
});
