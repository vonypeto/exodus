/** Response shapes of the account and auth services (docs/api). */
export type Account = {
  id: string;
  email: string;
  username: string;
  roles: string[];
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING' | 'DELETED';
  firstName?: string;
  lastName?: string;
  /** `null` once cleared. */
  phoneNumber?: string | null;
  createdAt: string;
};

export type AccountSummary = {
  total: number;
  byStatus: Partial<Record<Account['status'], number>>;
  registrationsByDay: { day: string; count: number }[];
};

export type AuditEntry = {
  id: string;
  actor: string | null;
  action: 'account.created' | 'account.updated' | 'account.status-changed' | 'account.deleted';
  target: string;
  /** Missing when nothing changed: MongoDB drops the empty object (deletions come back without it). */
  changes?: Record<string, unknown>;
  at: string;
};

export type Connection<T> = {
  edges: { node: T; cursor: string }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
};
