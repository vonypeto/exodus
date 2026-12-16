import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { AccountForm } from '@/features/backoffice/account-form';
import type { NewAccount } from '@/features/backoffice/account-form';
import { requireAdmin } from '@/features/backoffice/require-admin';
import { api } from '@/lib/api';
import type { Account, Connection } from '@/lib/types';

const STATUSES = ['ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'] as const;
// DELETED is final: only the Delete button (with confirmation) sets it.
const EDITABLE_STATUSES = STATUSES.filter((value) => value !== 'DELETED');
const PAGE_SIZE = 20;

/** Backoffice CRUD on accounts: admins only, behind the `admin-accounts` feature flag. */
export const Route = createFileRoute('/backoffice/accounts')({
  beforeLoad: ({ context }) => requireAdmin(context, 'admin-accounts'),
  component: AccountsPage,
});

function AccountsPage() {
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['accounts'] });
  // The list is a projection (eventually consistent): show the changed row from the response right away.
  const replaceRow = (account: Account) =>
    queryClient.setQueriesData<InfiniteData<Connection<Account>>>({ queryKey: ['accounts'] }, (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          edges: page.edges.map((edge) => (edge.node.id === account.id ? { ...edge, node: account } : edge)),
        })),
      }
    );

  const accounts = useInfiniteQuery({
    queryKey: ['accounts', status],
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ first: String(PAGE_SIZE) });
      if (pageParam) query.set('after', pageParam);
      if (status) query.set('status', status);
      return api<Connection<Account>>(`/account/accounts?${query}`);
    },
    getNextPageParam: (page) => (page.pageInfo.hasNextPage ? (page.pageInfo.endCursor ?? undefined) : undefined),
  });

  const create = useMutation({
    mutationFn: (input: NewAccount) => api<Account>('/account/accounts', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({ id, ...profile }: { id: string; firstName: string; lastName: string }) =>
      api<Account>(`/account/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(profile) }),
    onSuccess: (account) => {
      setEditing(null);
      replaceRow(account);
    },
  });
  const changeStatus = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) =>
      api<Account>(`/account/accounts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: next }) }),
    onSuccess: replaceRow,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<Account>(`/account/accounts/${id}`, { method: 'DELETE' }),
    onSuccess: replaceRow,
  });

  const error = accounts.error ?? create.error ?? update.error ?? changeStatus.error ?? remove.error;
  const rows = accounts.data?.pages.flatMap((page) => page.edges.map((edge) => edge.node)) ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>New account</CardTitle>
          <CardDescription>The member can sign in a moment later, once auth has projected the account.</CardDescription>
        </CardHeader>
        <AccountForm onSubmit={(input) => create.mutateAsync(input)} pending={create.isPending} />
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Accounts</CardTitle>
          <select
            aria-label="Filter by status"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {STATUSES.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </CardHeader>
        {error && <Alert>{error.message}</Alert>}
        <Table>
          <thead>
            <tr>
              <TableHead>Username</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </tr>
          </thead>
          <tbody>
            {accounts.isPending && (
              <tr>
                <TableCell colSpan={5} className="text-muted-foreground">
                  Loading…
                </TableCell>
              </tr>
            )}
            {!accounts.isPending && rows.length === 0 && (
              <tr>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No accounts.
                </TableCell>
              </tr>
            )}
            {rows.map((account) =>
              editing === account.id ? (
                <EditRow
                  key={account.id}
                  account={account}
                  pending={update.isPending}
                  onSave={(profile) => update.mutate({ id: account.id, ...profile })}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <tr key={account.id}>
                  <TableCell>{account.username}</TableCell>
                  <TableCell>{account.email}</TableCell>
                  <TableCell>{[account.firstName, account.lastName].filter(Boolean).join(' ') || '—'}</TableCell>
                  <TableCell>
                    <select
                      aria-label={`Status of ${account.username}`}
                      className="h-8 rounded-md border bg-background px-2 text-sm"
                      value={account.status}
                      disabled={changeStatus.isPending || account.status === 'DELETED'}
                      onChange={(event) => changeStatus.mutate({ id: account.id, next: event.target.value })}
                    >
                      {(account.status === 'DELETED' ? STATUSES : EDITABLE_STATUSES).map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="space-x-2 text-right whitespace-nowrap">
                    <Button size="sm" variant="outline" disabled={account.status === 'DELETED'} onClick={() => setEditing(account.id)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={remove.isPending || account.status === 'DELETED'}
                      onClick={() => window.confirm(`Delete ${account.username}? They can no longer sign in.`) && remove.mutate(account.id)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </tr>
              )
            )}
          </tbody>
        </Table>
        <div className="mt-4 flex justify-center">
          {accounts.hasNextPage && (
            <Button variant="outline" onClick={() => accounts.fetchNextPage()} disabled={accounts.isFetchingNextPage}>
              {accounts.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

function EditRow({
  account,
  pending,
  onSave,
  onCancel,
}: {
  account: Account;
  pending: boolean;
  onSave: (profile: { firstName: string; lastName: string }) => void;
  onCancel: () => void;
}) {
  const [firstName, setFirstName] = useState(account.firstName ?? '');
  const [lastName, setLastName] = useState(account.lastName ?? '');
  return (
    <tr>
      <TableCell>{account.username}</TableCell>
      <TableCell>{account.email}</TableCell>
      <TableCell>
        <div className="flex gap-2">
          <Input aria-label="First name" value={firstName} onChange={(event) => setFirstName(event.target.value)} />
          <Input aria-label="Last name" value={lastName} onChange={(event) => setLastName(event.target.value)} />
        </div>
      </TableCell>
      <TableCell>
        <Badge variant={account.status === 'ACTIVE' ? 'success' : 'warning'}>{account.status}</Badge>
      </TableCell>
      <TableCell className="space-x-2 text-right whitespace-nowrap">
        <Button size="sm" disabled={pending} onClick={() => onSave({ firstName, lastName })}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </TableCell>
    </tr>
  );
}
