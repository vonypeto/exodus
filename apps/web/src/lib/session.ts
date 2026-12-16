export type Tokens = { accessToken: string; refreshToken: string };

export type SessionUser = { id: string; roles: string[] };

const KEY = 'exodus.session';

/**
 * Tokens live in sessionStorage: they survive a reload, not a closed tab. Any XSS can read them;
 * for higher assurance put a backend-for-frontend in front and keep the refresh token in an
 * httpOnly cookie (see docs/guides/frontend.md).
 */
export const session = {
  get(): Tokens | null {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  },
  set(tokens: Tokens) {
    sessionStorage.setItem(KEY, JSON.stringify(tokens));
  },
  clear() {
    sessionStorage.removeItem(KEY);
  },
  /** Claims for the UI only (show/hide); the services verify the token on every request. */
  user(): SessionUser | null {
    const token = session.get()?.accessToken;
    if (!token) return null;
    const payload = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return { id: payload.sub, roles: payload.roles ?? [] };
  },
};
