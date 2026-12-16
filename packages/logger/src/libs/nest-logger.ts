import type { LoggerService } from '@nestjs/common';
import { Logger, LogLevel } from './logger';

/**
 * Routes Nest's own logs (and every `new Logger(Context)` from `@nestjs/common`)
 * through `@exodus/logger`, so one format covers framework and application logs.
 * Install with `app.useLogger(new NestLogger(SERVICE_NAME))`.
 */
export class NestLogger implements LoggerService {
  private readonly logger: Logger;

  constructor(service: string) {
    this.logger = new Logger([service]);
  }

  log(message: unknown, ...params: unknown[]) {
    this.write('info', message, params);
  }

  error(message: unknown, ...params: unknown[]) {
    this.write('error', message, params);
  }

  warn(message: unknown, ...params: unknown[]) {
    this.write('warn', message, params);
  }

  debug(message: unknown, ...params: unknown[]) {
    this.write('debug', message, params);
  }

  verbose(message: unknown, ...params: unknown[]) {
    this.write('verbose', message, params);
  }

  fatal(message: unknown, ...params: unknown[]) {
    this.write('error', message, params);
  }

  /** Nest passes `(message, ...optionalParams, context)`; for errors the params include a stack. */
  private write(level: LogLevel, message: unknown, params: unknown[]) {
    const context = typeof params[params.length - 1] === 'string' ? (params.pop() as string) : undefined;
    const logger = context ? this.logger.context(context) : this.logger;
    if (message instanceof Error) {
      logger[level](message.message, { error: message });
      return;
    }
    const data: Record<string, unknown> = {};
    for (const [index, param] of params.entries()) {
      if (param === undefined) continue;
      if (typeof param === 'string' && level === 'error') data['stack'] = param;
      else if (param instanceof Error) data['error'] = param;
      else if (param && typeof param === 'object' && !Array.isArray(param)) Object.assign(data, param);
      else data[`arg${index}`] = param;
    }
    const text = typeof message === 'string' ? message : JSON.stringify(message);
    logger[level](text, Object.keys(data).length > 0 ? data : undefined);
  }
}
