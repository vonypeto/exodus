import { ObjectId } from '@exodus/object-id';
import { AccountRole } from '@exodus/common';

/** The authenticated caller, attached to the request by `JwtAuthGuard`. */
export type AuthUser = {
  id: ObjectId;
  roles: AccountRole[];
  sessionId: string;
};

/** Claims carried by an access token issued by the auth service. */
export type AccessTokenClaims = {
  sub: string;
  sid: string;
  roles: AccountRole[];
  typ: 'access';
};
