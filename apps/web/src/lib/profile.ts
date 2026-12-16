import type { Account } from './types';

export type ProfileUpdate = Pick<Account, 'firstName' | 'lastName' | 'phoneNumber'>;

/**
 * Body for `PATCH /accounts/me` and `PATCH /accounts/:id` (UpdateProfileDto). The API rejects an empty phone
 * number but accepts `null` (`@IsOptional` skips it; the account service stores it), so a cleared number that
 * was saved before is sent as `null`, and an empty one that never was is left out.
 */
export function toProfileUpdate(
  { firstName, lastName, phoneNumber }: { firstName: string; lastName: string; phoneNumber: string },
  savedPhoneNumber?: string | null
): ProfileUpdate {
  const phone = phoneNumber.trim();
  if (phone) return { firstName, lastName, phoneNumber: phone };
  return savedPhoneNumber ? { firstName, lastName, phoneNumber: null } : { firstName, lastName };
}

/** Help text under every phone number input. */
export const PHONE_HINT = 'International format, for example +44 20 7946 0958.';
