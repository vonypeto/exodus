import { ObjectId } from '@exodus/object-id';
import { AccountRole } from '@exodus/common';
import { CredentialStatus } from '../credential/repositories/credential.repository';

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

/** A new member's identity (for the `MemberRegistered` event) and their first token pair. */
export type Registration = {
  account: ObjectId;
  email: string;
  username: string;
  tokens: TokenPair;
};

export type Me = {
  id: ObjectId;
  email: string;
  username: string;
  roles: AccountRole[];
  status: CredentialStatus;
};
