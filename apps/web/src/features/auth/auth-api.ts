import { api, ApiError } from '@/lib/api';
import { session, type Tokens } from '@/lib/session';
import type { Account } from '@/lib/types';

export async function signIn(identifier: string, password: string): Promise<void> {
  session.set(await api<Tokens>('/auth/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password }) }));
}

export async function signOut(): Promise<void> {
  await api('/auth/auth/logout', { method: 'POST' }).catch(() => undefined);
  session.clear();
}

export type RegisterInput = { email: string; username: string; password: string };

/**
 * Registers on the account service, then signs in. Auth learns about new members from its
 * projection a moment later, so the first sign-in attempts may get 401: retry briefly.
 */
export async function registerAndSignIn(input: RegisterInput, attempts = 10, delayMs = 500): Promise<Account> {
  const account = await api<Account>('/account/accounts/register', { method: 'POST', body: JSON.stringify(input) });
  for (let attempt = 1; ; attempt++) {
    try {
      await signIn(input.username, input.password);
      return account;
    } catch (error) {
      const notProjectedYet = error instanceof ApiError && error.status === 401;
      if (!notProjectedYet || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
