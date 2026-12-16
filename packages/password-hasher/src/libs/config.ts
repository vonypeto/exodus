export type ScryptParams = { N: number; r: number; p: number };

/**
 * OWASP-recommended scrypt setting with 32 MiB per hash (N=2^15, r=8, p=3). The N=2^17 variant needs
 * 128 MiB per hash and libuv runs four at once, so concurrent logins would exceed the pod memory limit.
 */
export const DEFAULT_SCRYPT_PARAMS: ScryptParams = { N: 2 ** 15, r: 8, p: 3 };
export const SCRYPT_KEY_LENGTH = 64;
export const SCRYPT_SALT_LENGTH = 16;
