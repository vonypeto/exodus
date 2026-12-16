export type ThrottleSettings = { maxAttempts: number; windowSeconds: number };

/** 5 failed sign-ins per identifier per 15 minutes. */
export const DEFAULT_THROTTLE: ThrottleSettings = { maxAttempts: 5, windowSeconds: 15 * 60 };
