import { Repository } from '@exodus/repository';
import { Account } from '../account.types';

/**
 * Persistence contract for the account read model. Implementations:
 * - `mongodb/account.mongodb.repository.ts` (active)
 * - `postgresql/account.postgresql.repository.ts`
 */
export type AccountRepository = Repository<Account>;
