export type HttpAccountClientOptions = {
  baseUrl: string;
  internalApiKey: string;
  timeoutMs?: number;
  attempts?: number;
};

export const DEFAULT_ACCOUNT_CLIENT_TIMEOUT_MS = 3_000;
export const DEFAULT_ACCOUNT_CLIENT_ATTEMPTS = 3;
