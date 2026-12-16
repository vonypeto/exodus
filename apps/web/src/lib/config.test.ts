import { describe, expect, test } from 'vitest';
import { parseFeatureFlags } from './config';

describe('parseFeatureFlags', () => {
  test('comma-separated, trimmed, empty entries ignored', () => {
    expect([...parseFeatureFlags(' admin-accounts, ,beta ')]).toEqual(['admin-accounts', 'beta']);
  });

  test('unset means no flags', () => {
    expect(parseFeatureFlags(undefined).size).toBe(0);
    expect(parseFeatureFlags('').size).toBe(0);
  });
});
