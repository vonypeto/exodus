import { api, ApiError } from '@/lib/api';
import { session, type Tokens } from '@/lib/session';
import type { Account } from '@/lib/types';

export async function signIn(identifier: string, password: string): Promise<void> {
  session.set(await api<Tokens>('/auth/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password }) }));
}

/** Best effort: an expired token is not refreshed just to sign out. */
export async function signOut(): Promise<void> {
  await api('/auth/auth/logout', { method: 'POST' }, { refresh: false }).catch(() => undefined);
  session.clear();
}

export type RegisterInput = { email: string; username: string; password: string };

/**
 * Registers on the account service, then signs in. Auth learns about new members from its
 * projection a moment later, so the first sign-in attempts may get 401: retry with backoff
 * (0.5, 1, 2, 4 s). Auth locks an identifier after 5 failed sign-ins, so stay below that.
 * A lock-out (429) is thrown as is. Otherwise the account exists: throw `SIGN_IN_PENDING`
 * (errorMessage says so) rather than the sign-in error, as a second submit would say it is taken.
 */
export async function registerAndSignIn(input: RegisterInput, attempts = 4, delayMs = 500): Promise<Account> {
  const account = await api<Account>('/account/accounts/register', { method: 'POST', body: JSON.stringify(input) });
  for (let attempt = 0; ; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, delayMs * 2 ** attempt));
    try {
      await signIn(input.username, input.password);
      return account;
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) throw error;
      const notProjectedYet = error instanceof ApiError && error.status === 401;
      if (!notProjectedYet || attempt + 1 >= attempts) {
        throw new ApiError(error instanceof ApiError ? error.status : 0, 'SIGN_IN_PENDING', 'account created, sign-in failed');
      }
    }
  }
}
