import { Connection, Schema } from 'mongoose';
import { MongooseRepository } from '@exodus/mongodb-repository';
import { AuditEntry } from '../audit-entry.repository';
import type { AuditRepository } from '../audit-entry.repository';

export function AuditMongoRepositoryFactory(connection: Connection): AuditRepository {
  return new MongooseRepository<AuditEntry>({
    connection,
    name: 'AuditEntry',
    collection: 'audit_logs',
    objectIdFields: ['actor', 'target'],
    fields: {
      actor: Buffer,
      action: { type: String, required: true },
      target: { type: Buffer, required: true },
      changes: { type: Schema.Types.Mixed, default: {} },
      at: { type: Date, required: true },
    },
    indexes: [[{ target: 1 }]],
  });
}
