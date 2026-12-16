import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import {
  DEFAULT_SCRYPT_PARAMS,
  SCRYPT_KEY_LENGTH as KEY_LENGTH,
  SCRYPT_SALT_LENGTH as SALT_LENGTH,
} from './config';
import type { ScryptParams } from './config';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptParams & { maxmem: number }
) => Promise<Buffer>;

const PREFIX = 'scrypt';

/**
 * Password hashing with Node's built-in scrypt (no native modules).
 * Format: `scrypt$N$r$p$<salt b64>$<hash b64>` so parameters can be raised later.
 */
export class PasswordHasher {
  constructor(private readonly params: ScryptParams = DEFAULT_SCRYPT_PARAMS) {}

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await this.derive(password, salt, this.params);
    const { N, r, p } = this.params;
    return [PREFIX, N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
  }

  async verify(password: string, encoded: string): Promise<boolean> {
    const parsed = parse(encoded);
    if (!parsed) return false;
    const key = await this.derive(password, parsed.salt, parsed.params);
    return key.length === parsed.key.length && timingSafeEqual(key, parsed.key);
  }

  /**
   * True when the stored hash uses other parameters than the current ones: weaker ones, or older
   * ones that cost more memory per verification (N=2^17 hashes from before the 32 MiB setting).
   */
  needsRehash(encoded: string): boolean {
    const parsed = parse(encoded);
    if (!parsed) return true;
    const { N, r, p } = this.params;
    return parsed.params.N !== N || parsed.params.r !== r || parsed.params.p !== p;
  }

  /** Spends the same time as a real verification (prevents user enumeration by timing). */
  async verifyDummy(password: string): Promise<false> {
    await this.derive(password, randomBytes(SALT_LENGTH), this.params);
    return false;
  }

  private derive(password: string, salt: Buffer, params: ScryptParams) {
    return scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, {
      ...params,
      maxmem: 256 * params.N * params.r,
    });
  }
}

function parse(encoded: string) {
  const [prefix, N, r, p, salt, key] = encoded.split('$');
  if (prefix !== PREFIX || !salt || !key) return null;
  return {
    params: { N: Number(N), r: Number(r), p: Number(p) },
    salt: Buffer.from(salt, 'base64'),
    key: Buffer.from(key, 'base64'),
  };
}
