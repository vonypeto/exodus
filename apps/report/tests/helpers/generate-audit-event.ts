import { AuditAsyncEventType } from '@exodus/common';
import type { AuditAction, AuditLoggedAsyncEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';

export function generateAuditLoggedEvent(action: AuditAction = 'account.updated', target = ObjectId.generate(ObjectType.Account)) {
  return {
    id: ObjectId.generate(ObjectType.Event),
    type: AuditAsyncEventType.Logged,
    payload: { actor: ObjectId.generate(ObjectType.Account), action, target, changes: { firstName: 'Ada' } },
    timestamp: new Date(),
  } satisfies AuditLoggedAsyncEvent;
}
