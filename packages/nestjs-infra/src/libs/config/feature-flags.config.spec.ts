import { ConfigService } from '@exodus/config';
import { featureEnabled } from './feature-flags.config';

const config = (data: Record<string, string>) => new ConfigService({ data });

describe('featureEnabled', () => {
  test('on only when listed', () => {
    const flags = config({ FEATURE_FLAGS: 'admin-accounts, beta' });
    expect(featureEnabled(flags, 'beta')).toBe(true);
    expect(featureEnabled(flags, 'admin')).toBe(false);
  });

  test('unset means off', () => {
    expect(featureEnabled(config({}), 'beta')).toBe(false);
  });
});
