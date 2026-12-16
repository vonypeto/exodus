import type { AsyncEvent } from '@exodus/async-event-module';
import { ObjectId } from '@exodus/object-id';

export const AuditAsyncEventType = {
  Logged: 'AuditLogged',
} as const;

export type AuditAction = 'account.created' | 'account.updated' | 'account.status-changed' | 'account.deleted';

/** Who did what to which record; the report service stores it (dispatch target: Report). */
export type AuditLoggedAsyncEvent = AsyncEvent<
  typeof AuditAsyncEventType.Logged,
  {
    /** The signed-in user; null for self-registration. */
    actor: ObjectId | null;
    action: AuditAction;
    target: ObjectId;
    /** The changed fields (never secrets). */
    changes: Record<string, unknown>;
  }
>;
