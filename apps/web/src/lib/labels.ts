import type { Account, AuditEntry } from './types';

export type AccountStatus = Account['status'];

/** Every account status, in the order filters and report cards list them. */
export const ACCOUNT_STATUSES: readonly AccountStatus[] = ['ACTIVE', 'PENDING', 'SUSPENDED', 'INACTIVE', 'DELETED'];

const STATUS_LABELS: Record<AccountStatus, string> = {
  ACTIVE: 'Active',
  PENDING: 'Pending',
  SUSPENDED: 'Suspended',
  INACTIVE: 'Inactive',
  DELETED: 'Deleted',
};

export const statusLabel = (status: AccountStatus): string => STATUS_LABELS[status] ?? status;

export function statusVariant(status: AccountStatus): 'success' | 'warning' | 'destructive' {
  if (status === 'ACTIVE') return 'success';
  return status === 'DELETED' ? 'destructive' : 'warning';
}

const ACTION_LABELS: Record<AuditEntry['action'], string> = {
  'account.created': 'Created',
  'account.updated': 'Profile updated',
  'account.status-changed': 'Status changed',
  'account.deleted': 'Deleted',
};

export const actionLabel = (action: AuditEntry['action']): string => ACTION_LABELS[action] ?? action;

const ROLE_LABELS: Record<string, string> = { MEMBER: 'Member', ADMIN: 'Admin' };

const FIELD_LABELS: Record<string, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  phoneNumber: 'Phone number',
};

/** "firstName" → "First name"; known fields use their form label. */
const fieldLabel = (key: string) =>
  FIELD_LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (first) => first.toUpperCase()).replace(/ (\w)/g, (_, c: string) => ` ${c.toLowerCase()}`);

/** An audit entry's changes as "Status: Suspended · Reason: spam"; "—" when there are none (or no object at all). */
export function formatChanges(changes: unknown): string {
  if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) return '—';
  const parts = Object.entries(changes).map(([key, value]) => {
    const text =
      key === 'status' && typeof value === 'string'
        ? statusLabel(value as AccountStatus)
        : Array.isArray(value)
          ? value.map((item) => (key === 'roles' ? (ROLE_LABELS[item as string] ?? item) : item)).join(', ')
          : typeof value === 'object' && value !== null
            ? JSON.stringify(value)
            : String(value);
    return `${fieldLabel(key)}: ${text}`;
  });
  return parts.join(' · ') || '—';
}

export const actionVariant = (action: AuditEntry['action']): 'default' | 'destructive' =>
  action === 'account.deleted' ? 'destructive' : 'default';
