import type { AccountRepository } from '../../../features/account/repositories/account.repository';

/** State every account projection handler receives. */
export type AccountProjectionState = { accounts: AccountRepository };
