import { ConfigService } from '@exodus/config';
import { DEFAULT_POSTGRES_STATEMENT_TIMEOUT_MS, positiveIntegerOr, postgresPoolConfig } from './config';

function configWith(values: Record<string, string>): ConfigService {
  return {
    getString: (key: string) => values[key],
    getNumber: (key: string) => (values[key] === undefined ? undefined : Number(values[key])),
    getPositiveInteger: (key: string) => (values[key] === undefined ? undefined : Number(values[key])),
  } as unknown as ConfigService;
}

describe('postgresPoolConfig', () => {
  const options = { uriConfigKey: 'TEST_POSTGRES_URI' };

  test('uses the configured statement timeout', () => {
    const config = configWith({ TEST_POSTGRES_URI: 'postgres://x', POSTGRES_STATEMENT_TIMEOUT_MS: '2500' });
    expect(postgresPoolConfig(config, options).statement_timeout).toBe(2500);
  });

  test.each(['', '0', '-5', 'abc', '1.5'])('never disables the timeout for %p', (raw) => {
    const config = configWith({ TEST_POSTGRES_URI: 'postgres://x', POSTGRES_STATEMENT_TIMEOUT_MS: raw });
    expect(postgresPoolConfig(config, options).statement_timeout).toBe(DEFAULT_POSTGRES_STATEMENT_TIMEOUT_MS);
  });

  test('positiveIntegerOr', () => {
    expect(positiveIntegerOr(undefined, 7)).toBe(7);
    expect(positiveIntegerOr(Number.NaN, 7)).toBe(7);
    expect(positiveIntegerOr(3, 7)).toBe(3);
  });
});
