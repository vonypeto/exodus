import { ObjectId } from '@exodus/object-id';
import { AccountRole } from '@exodus/common';
import { CredentialStatus } from '../credential/credential.types';

export type AuthSettings = { refreshTokenTtlSeconds: number };

export const DEFAULT_REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Request metadata stored on the session for auditing. */
export type ClientInfo = { ip?: string; userAgent?: string };

export type RegisterInput = { email: string; username: string; password: string };

export type LoginInput = { identifier: string; password: string };

export type TokenPair = {
  tokenType: 'Bearer';
  accessToken: string;
  /** Access-token lifetime in seconds. */
  expiresIn: number;
  refreshToken: string;
};

export type Me = {
  id: ObjectId;
  email: string;
  username: string;
  roles: AccountRole[];
  status: CredentialStatus;
};
