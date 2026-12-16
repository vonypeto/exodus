export type ScryptParams = { N: number; r: number; p: number };

/** OWASP-recommended scrypt baseline (N=2^17, r=8, p=1). */
export const DEFAULT_SCRYPT_PARAMS: ScryptParams = { N: 2 ** 17, r: 8, p: 1 };
export const SCRYPT_KEY_LENGTH = 64;
export const SCRYPT_SALT_LENGTH = 16;
