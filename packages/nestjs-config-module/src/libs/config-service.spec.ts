import { Test } from '@nestjs/testing';
import { faker } from '@faker-js/faker';
import { ConfigService, InvalidConfigError, MissingConfigError } from './config.service';
import { Tokens } from './tokens';
import { ConfigModuleOptions } from './config';

async function fixture(options?: ConfigModuleOptions) {
  const module = await Test.createTestingModule({
    providers: [
      ConfigService,
      {
        provide: Tokens.ConfigOptions,
        useValue: options,
      },
    ],
  }).compile();

  return { module };
}

describe('ConfigService', () => {
  test.concurrent('should be defined', async () => {
    const { module } = await fixture();

    const service = module.get<ConfigService>(ConfigService);

    expect(service).toBeDefined();
  });

  test.concurrent('should return value', async () => {
    const options = {
      data: {
        JWT_SECRET_KEY: faker.git.commitSha(),
      },
    };

    const { module } = await fixture(options);

    const service = module.get<ConfigService>(ConfigService);

    expect(service.getString('JWT_SECRET_KEY')).toEqual(
      options.data.JWT_SECRET_KEY,
    );
  });

  describe('an empty value counts as missing', () => {
    const service = new ConfigService({ data: { EMPTY: '', BLANK: '  ' } });

    test.each(['EMPTY', 'BLANK'])('%s', (key) => {
      expect(() => service.getString(key)).toThrow(MissingConfigError);
      expect(service.getString(key, { optional: true })).toBeUndefined();
      expect(service.getNumber(key, { optional: true })).toBeUndefined();
      expect(service.getPositiveInteger(key, { optional: true })).toBeUndefined();
    });

    test('also from the environment (e.g. `KEY=` in .env)', () => {
      process.env['CONFIG_SPEC_EMPTY'] = '';
      try {
        expect(new ConfigService({}).getString('CONFIG_SPEC_EMPTY', { optional: true })).toBeUndefined();
      } finally {
        delete process.env['CONFIG_SPEC_EMPTY'];
      }
    });
  });

  describe('numbers', () => {
    const service = new ConfigService({
      data: { TEN: '10', JUNK: 'ten', INFINITE: 'Infinity', ZERO: '0', NEGATIVE: '-5', FRACTION: '1.5' },
    });

    test('parses a number', () => {
      expect(service.getNumber('TEN')).toBe(10);
      expect(service.getNumber('ZERO')).toBe(0);
      expect(service.getPositiveInteger('TEN')).toBe(10);
    });

    test.each(['JUNK', 'INFINITE'])('rejects %s with the key in the message', (key) => {
      expect(() => service.getNumber(key, { optional: true })).toThrow(InvalidConfigError);
      expect(() => service.getNumber(key)).toThrow(`invalid config: key=${key}`);
    });

    test.each(['ZERO', 'NEGATIVE', 'FRACTION', 'JUNK'])('getPositiveInteger rejects %s', (key) => {
      expect(() => service.getPositiveInteger(key, { optional: true })).toThrow(InvalidConfigError);
    });
  });
});
