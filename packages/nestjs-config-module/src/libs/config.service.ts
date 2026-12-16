import { Injectable, Optional, Inject, Global } from '@nestjs/common';
import { Tokens } from './tokens';
import type { ConfigModuleOptions } from './config';
import { parse as parseYaml } from 'yaml';

export class MissingConfigError extends Error {
  constructor(key: string) {
    super(`missing config: key=${key}`);
  }
}

export class InvalidConfigError extends Error {
  constructor(key: string, expected: string) {
    super(`invalid config: key=${key} (expected ${expected})`);
  }
}

@Global()
@Injectable()
export class ConfigService {
  constructor(
    @Inject(Tokens.ConfigOptions)
    @Optional()
    private options: ConfigModuleOptions
  ) {}
  private get(key: string): string {
    const value = this.options?.data?.[key] || process.env[key];

    // `KEY=` in an env file or chart means "not set", not an empty value.
    if (value === undefined || value.trim() === '') {
      throw new MissingConfigError(key);
    }

    return value;
  }

  public getString(
    key: string,
    opts?: {
      optional?: true;
    }
  ): string | undefined {
    try {
      return this.get(key);
    } catch (err) {
      if (opts?.optional && err instanceof MissingConfigError) {
        return undefined;
      }

      throw err;
    }
  }

  public getNumber(
    key: string,
    opts?: {
      optional?: true;
    }
  ): number | undefined {
    let value: number;
    try {
      value = Number(this.get(key));
    } catch (err) {
      if (opts?.optional && err instanceof MissingConfigError) {
        return undefined;
      }

      throw err;
    }

    if (!Number.isFinite(value)) {
      throw new InvalidConfigError(key, 'a number');
    }

    return value;
  }

  /** For sizes, counts and durations, where 0, a negative or a fraction is a mistake. */
  public getPositiveInteger(
    key: string,
    opts?: {
      optional?: true;
    }
  ): number | undefined {
    const value = this.getNumber(key, opts);

    if (value !== undefined && !(Number.isInteger(value) && value > 0)) {
      throw new InvalidConfigError(key, 'a positive integer');
    }

    return value;
  }

  public getBoolean(key: string): boolean {
    try {
      const value = this.get(key);

      return Boolean(value);
    } catch (err) {
      if (err instanceof MissingConfigError) {
        return false;
      }

      throw err;
    }
  }

  public getObject(
    key: string,
    opts?: {
      optional?: true;
    }
  ): object | undefined {
    try {
      return parseYaml(this.get(key));
    } catch (err) {
      if (opts?.optional && err instanceof MissingConfigError) {
        return undefined;
      }

      throw err;
    }
  }
}
