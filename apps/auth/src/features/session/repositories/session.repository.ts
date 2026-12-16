import { Repository } from '@exodus/repository';
import { Session } from '../session.types';

/**
 * Persistence contract for sessions. Implementations:
 * - `mongodb/session.mongodb.repository.ts` (active)
 * - `postgresql/session.postgresql.repository.ts`
 */
export type SessionRepository = Repository<Session>;
