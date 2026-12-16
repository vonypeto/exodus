import { styleText } from 'util';
import { formatJson, formatText } from './format';

export type LogLevel = 'error' | 'warn' | 'info' | 'verbose' | 'debug';
export type LogFormat = 'text' | 'json';

const WEIGHTS: Record<LogLevel, number> = { error: 1, warn: 2, info: 3, verbose: 4, debug: 5 };
type LevelColor = 'red' | 'yellow' | 'blue' | 'green' | 'magenta';

const COLORS: Record<LogLevel, LevelColor> = {
  error: 'red',
  warn: 'yellow',
  info: 'blue',
  verbose: 'green',
  debug: 'magenta',
};
const LEVEL_WIDTH = 7;

export type LoggerOptions = {
  /** Minimum level written; default `LOG_LEVEL` env or `info`. */
  level?: LogLevel;
  /** `json` for log aggregation, `text` for people; default `LOG_FORMAT` env, else json in production. */
  format?: LogFormat;
};

function isLogLevel(value: string | undefined): value is LogLevel {
  return value !== undefined && value in WEIGHTS;
}

function defaultFormat(): LogFormat {
  const configured = process.env['LOG_FORMAT'];
  if (configured === 'json' || configured === 'text') return configured;
  return process.env['NODE_ENV'] === 'production' ? 'json' : 'text';
}

/**
 * Structured logger: `new Logger(['account', 'AccountController']).info('created', { account })`.
 * Data is flattened to `key=value` pairs (or JSON fields) and secrets are redacted.
 * Errors and warnings go to stderr, everything else to stdout.
 */
export class Logger {
  private readonly level: LogLevel;
  private readonly format: LogFormat;

  constructor(
    private readonly contexts: string[] = [],
    options: LoggerOptions = {}
  ) {
    const envLevel = process.env['LOG_LEVEL'];
    this.level = options.level ?? (isLogLevel(envLevel) ? envLevel : 'info');
    this.format = options.format ?? defaultFormat();
  }

  /** A child logger with more context, e.g. `logger.context('AccountProjection')`. */
  context(...contexts: string[]): Logger {
    return new Logger([...this.contexts, ...contexts], { level: this.level, format: this.format });
  }

  isEnabled(level: LogLevel): boolean {
    return WEIGHTS[level] <= WEIGHTS[this.level];
  }

  error(message: string, data?: Record<string, unknown>) {
    this.write('error', message, data);
  }

  warn(message: string, data?: Record<string, unknown>) {
    this.write('warn', message, data);
  }

  info(message: string, data?: Record<string, unknown>) {
    this.write('info', message, data);
  }

  verbose(message: string, data?: Record<string, unknown>) {
    this.write('verbose', message, data);
  }

  debug(message: string, data?: Record<string, unknown>) {
    this.write('debug', message, data);
  }

  private write(level: LogLevel, message: string, data?: Record<string, unknown>) {
    if (!this.isEnabled(level)) return;
    const line =
      this.format === 'json'
        ? formatJson({ time: new Date(), level, contexts: this.contexts, message, data })
        : this.text(level, message, data);
    const stream = level === 'error' || level === 'warn' ? process.stderr : process.stdout;
    stream.write(`${line}\n`);
  }

  private text(level: LogLevel, message: string, data?: Record<string, unknown>): string {
    const tokens = [styleText(['bold', COLORS[level]], level.padStart(LEVEL_WIDTH, ' '))];
    if (this.contexts.length > 0) tokens.push(styleText('cyan', this.contexts.join(',')));
    tokens.push(formatText(message, data));
    return tokens.join(' ');
  }
}
