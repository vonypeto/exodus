import { ObjectId } from '@exodus/object-id';
import { REDACTED, formatJson, formatText } from './format';
import { Logger } from './logger';

describe('formatText', () => {
  test('writes flattened key=value pairs and quotes values with spaces', () => {
    const id = ObjectId.generate();
    expect(formatText('account created', { account: { id, email: 'ada@example.com' }, attempts: 2, note: 'two words' })).toBe(
      `account created: account.id=${id.toString()} account.email=ada@example.com attempts=2 note="two words"`
    );
  });

  test('redacts secrets anywhere in the key path', () => {
    const line = formatText('login', { password: 'hunter2', headers: { authorization: 'Bearer x' }, refreshToken: 'r' });
    expect(line).not.toContain('hunter2');
    expect(line).not.toContain('Bearer x');
    expect(line).toBe(`login: password=${REDACTED} headers.authorization=${REDACTED} refreshToken=${REDACTED}`);
  });

  test('includes error name, message and code', () => {
    const error = Object.assign(new Error('boom'), { code: 'E_FAIL' });
    expect(formatText('failed', { error })).toContain('error.name=Error error.message=boom error.code=E_FAIL');
  });
});

describe('formatJson', () => {
  test('writes one JSON object with typed fields', () => {
    const parsed = JSON.parse(
      formatJson({ time: new Date('2026-01-01T00:00:00Z'), level: 'info', contexts: ['auth'], message: 'ok', data: { n: 1, token: 'x' } })
    );
    expect(parsed).toEqual({ time: '2026-01-01T00:00:00.000Z', level: 'info', context: 'auth', message: 'ok', n: 1, token: REDACTED });
  });
});

describe('Logger', () => {
  test('filters by level and routes errors to stderr', () => {
    const out = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const err = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const logger = new Logger(['test'], { level: 'warn', format: 'json' });
      logger.info('hidden');
      logger.error('shown', { code: 1 });

      expect(out).not.toHaveBeenCalled();
      expect(err).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(err.mock.calls[0]?.[0]))).toMatchObject({ level: 'error', context: 'test', message: 'shown', code: 1 });
    } finally {
      out.mockRestore();
      err.mockRestore();
    }
  });

  test('context() adds to the context list', () => {
    const err = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      new Logger(['account'], { format: 'json' }).context('Projection').warn('lagging');
      expect(JSON.parse(String(err.mock.calls[0]?.[0])).context).toBe('account,Projection');
    } finally {
      err.mockRestore();
    }
  });
});
