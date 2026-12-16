/** Async-event contexts: each service consumes topic `async-event-<context>`. */
export const AsyncEventContexts = {
  Account: 'account',
  Report: 'report',
} as const;
