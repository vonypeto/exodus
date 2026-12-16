import { Entity, Repository } from '@exodus/repository';
import { AccountRole } from '@exodus/common';

export enum CredentialStatus {
  /** Registration started; the account service has not confirmed the account yet. */
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  /** Account suspended/deleted upstream: sign-in blocked, sessions revoked. */
  DISABLED = 'DISABLED',
}

/** Owned by the auth service only. `id` equals the account id. */
export type Credential = Entity & {
  email: string;
  username: string;
  passwordHash: string;
  status: CredentialStatus;
  roles: AccountRole[];
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Persistence contract for credentials. Implementations:
 * - `mongodb/credential.mongodb.repository.ts` (active)
 * - `postgresql/credential.postgresql.repository.ts`
 */
export type CredentialRepository = Repository<Credential>;
