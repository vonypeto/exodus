import { ConfigService } from '@exodus/config';

export type AuthSettings = { refreshTokenTtlSeconds: number };

export const DEFAULT_REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

export const AuthConfigKeys = {
  RefreshTokenTtlSeconds: 'AUTH_REFRESH_TOKEN_TTL_SECONDS',
} as const;

export function authSettingsFromConfig(config: ConfigService): AuthSettings {
  return {
    refreshTokenTtlSeconds:
      config.getPositiveInteger(AuthConfigKeys.RefreshTokenTtlSeconds, { optional: true }) ??
      DEFAULT_REFRESH_TOKEN_TTL_SECONDS,
  };
}
