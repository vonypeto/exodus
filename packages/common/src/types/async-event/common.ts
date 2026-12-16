/** Async-event contexts: each service consumes topic `async-event-<context>`. */
export const AsyncEventContexts = {
  Account: 'account',
  Auth: 'auth',
} as const;
