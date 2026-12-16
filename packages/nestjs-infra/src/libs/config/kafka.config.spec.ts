import { ConfigService, MissingConfigError } from '@exodus/config';
import { kafkaSecurity } from './kafka.config';
import { redisHostPort } from './async-event.config';

const config = (data: Record<string, string>) => new ConfigService({ data });

describe('kafkaSecurity', () => {
  test('unset means plaintext without authentication', () => {
    expect(kafkaSecurity(config({}))).toEqual({});
  });

  test('TLS with SASL/SCRAM (e.g. Amazon MSK)', () => {
    expect(
      kafkaSecurity(
        config({
          KAFKA_SSL: 'true',
          KAFKA_SASL_MECHANISM: 'SCRAM-SHA-512',
          KAFKA_SASL_USERNAME: 'svc',
          KAFKA_SASL_PASSWORD: 'secret',
        })
      )
    ).toEqual({ ssl: true, sasl: { mechanism: 'scram-sha-512', username: 'svc', password: 'secret' } });
  });

  test('rejects an unknown mechanism', () => {
    expect(() => kafkaSecurity(config({ KAFKA_SASL_MECHANISM: 'aws' }))).toThrow('KAFKA_SASL_MECHANISM');
  });
});

describe('redisHostPort', () => {
  test('host:port, no TLS, no credentials by default', () => {
    expect(redisHostPort(config({ REDIS_ENDPOINT: 'redis:6379' }))).toMatchObject({
      host: 'redis',
      port: 6379,
      tls: undefined,
      password: undefined,
    });
  });

  test('rediss:// turns TLS on and credentials come from REDIS_USERNAME / REDIS_PASSWORD', () => {
    expect(
      redisHostPort(config({ REDIS_ENDPOINT: 'rediss://cache.aws:6380', REDIS_USERNAME: 'app', REDIS_PASSWORD: 'pw' }))
    ).toEqual({ host: 'cache.aws', port: 6380, tls: true, username: 'app', password: 'pw' });
  });

  test('REDIS_ENDPOINT is required (no silent localhost fallback)', () => {
    const previous = process.env['REDIS_ENDPOINT'];
    delete process.env['REDIS_ENDPOINT'];
    try {
      expect(() => redisHostPort(config({}))).toThrow(MissingConfigError);
      expect(() => redisHostPort(config({ REDIS_ENDPOINT: '' }))).toThrow(MissingConfigError);
    } finally {
      if (previous !== undefined) process.env['REDIS_ENDPOINT'] = previous;
    }
  });
});
