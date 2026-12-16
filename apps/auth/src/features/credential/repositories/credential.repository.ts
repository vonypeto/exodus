import { Repository } from '@exodus/repository';
import { Credential } from '../credential.types';

/**
 * Persistence contract for credentials. Implementations:
 * - `mongodb/credential.mongodb.repository.ts` (active)
 * - `postgresql/credential.postgresql.repository.ts`
 */
export type CredentialRepository = Repository<Credential>;
