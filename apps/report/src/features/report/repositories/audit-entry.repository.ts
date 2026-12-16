import { Entity, Repository } from '@exodus/repository';
import { ObjectId } from '@exodus/object-id';
import type { AuditAction } from '@exodus/common';

/** One audited change; `id` is the AuditLogged event id, so redeliveries are ignored. */
export type AuditEntry = Entity & {
  actor: ObjectId | null;
  action: AuditAction;
  target: ObjectId;
  changes: Record<string, unknown>;
  at: Date;
};

/**
 * Implementations:
 * - `mongodb/audit-entry.mongodb.repository.ts` (active)
 * - `postgresql/audit-entry.postgresql.repository.ts`
 */
export type AuditRepository = Repository<AuditEntry>;
