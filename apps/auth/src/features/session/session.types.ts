import { ObjectId } from '@exodus/object-id';
import { Entity } from '@exodus/repository';

/**
 * One refresh-token generation. Rotation creates a new session in the same
 * `family`; presenting a revoked session's token revokes the whole family.
 */
export type Session = Entity & {
  account: ObjectId;
  family: ObjectId;
  /** SHA-256 of the refresh-token secret; the secret itself is never stored. */
  secretHash: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt?: Date;
  replacedBy?: ObjectId;
  userAgent?: string;
  ip?: string;
};
