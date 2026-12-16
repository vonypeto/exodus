import { ConfigService } from '@exodus/config';

export const FEATURE_FLAGS_CONFIG_KEY = 'FEATURE_FLAGS';

/**
 * Feature flags from `FEATURE_FLAGS` ("a,b"): unset means every flag is off. Same format as the
 * web app's runtime config, so one value can switch a feature end to end.
 * @example if (featureEnabled(config, 'new-checkout')) { … }
 */
export function featureEnabled(config: ConfigService, flag: string): boolean {
  const raw = config.getString(FEATURE_FLAGS_CONFIG_KEY, { optional: true }) ?? '';
  return raw.split(',').some((entry) => entry.trim() === flag);
}
