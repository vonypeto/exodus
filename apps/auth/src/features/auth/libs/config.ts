import { ConfigService } from '@exodus/config';
import type { HttpAccountClientOptions } from '../../account-client/libs/config';

export type AuthSettings = { refreshTokenTtlSeconds: number };

export const DEFAULT_REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

export const AuthConfigKeys = {
  RefreshTokenTtlSeconds: 'AUTH_REFRESH_TOKEN_TTL_SECONDS',
  AccountServiceUrl: 'ACCOUNT_SERVICE_URL',
  InternalApiKey: 'INTERNAL_API_KEY',
} as const;

export function authSettingsFromConfig(config: ConfigService): AuthSettings {
  return {
    refreshTokenTtlSeconds:
      config.getNumber(AuthConfigKeys.RefreshTokenTtlSeconds, { optional: true }) ??
      DEFAULT_REFRESH_TOKEN_TTL_SECONDS,
  };
}

export function accountClientOptionsFromConfig(config: ConfigService): HttpAccountClientOptions {
  return {
    baseUrl: config.getString(AuthConfigKeys.AccountServiceUrl) as string,
    internalApiKey: config.getString(AuthConfigKeys.InternalApiKey) as string,
  };
}
