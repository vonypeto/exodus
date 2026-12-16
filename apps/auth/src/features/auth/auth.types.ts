import { ObjectId } from '@exodus/object-id';
import { AccountRole } from '@exodus/common';
import { CredentialStatus } from '../credential/repositories/credential.repository';

/** Request metadata stored on the session for auditing. */
export type ClientInfo = { ip?: string; userAgent?: string };

export type LoginInput = { identifier: string; password: string };

export type TokenPair = {
  tokenType: 'Bearer';
  accessToken: string;
  /** Access-token lifetime in seconds. */
  expiresIn: number;
  refreshToken: string;
};

export type CreateCredentialInput = {
  id: ObjectId;
  email: string;
  username: string;
  passwordHash: string;
  roles: AccountRole[];
  createdAt?: Date;
};

export type Me = {
  id: ObjectId;
  email: string;
  username: string;
  roles: AccountRole[];
  status: CredentialStatus;
};
