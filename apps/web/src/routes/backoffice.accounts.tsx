import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { LiveStatus } from '@/components/live-status';
import { PageTitle } from '@/components/page-title';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { AccountForm } from '@/features/backoffice/account-form';
import type { NewAccount } from '@/features/backoffice/account-form';
import { requireAdmin } from '@/features/backoffice/require-admin';
import { api, ApiError, errorMessage } from '@/lib/api';
import { ACCOUNT_STATUSES, statusLabel, statusVariant, type AccountStatus } from '@/lib/labels';
import { PHONE_HINT, toProfileUpdate, type ProfileUpdate } from '@/lib/profile';
import type { Account, Connection } from '@/lib/types';

// What the status select offers. DELETED is final (only Delete sets it); PENDING is shown only on a pending row.
const SETTABLE_STATUSES: AccountStatus[] = ['ACTIVE', 'SUSPENDED', 'INACTIVE'];
const statusChoices = (current: AccountStatus) => (SETTABLE_STATUSES.includes(current) ? SETTABLE_STATUSES : [current, ...SETTABLE_STATUSES]);
const PAGE_SIZE = 20;
// The API searches emails by substring from 3 characters.
const EMAIL_SEARCH_MIN = 3;

/** Backoffice CRUD on accounts: admins only, behind the `admin-accounts` feature flag. */
export const Route = createFileRoute('/backoffice/accounts')({
  beforeLoad: ({ context }) => requireAdmin(context, 'admin-accounts'),
  component: AccountsPage,
});

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function AccountsPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const typedEmail = useDebounced(search.trim(), 300);
  const email = typedEmail.length >= EMAIL_SEARCH_MIN ? typedEmail : '';
  const searchTooShort = search.trim().length > 0 && search.trim().length < EMAIL_SEARCH_MIN;
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; next: AccountStatus } | null>(null);
  const [notice, setNotice] = useState('');
  const listTitle = useRef<HTMLHeadingElement>(null);
  // The control to focus once it is rendered (and enabled) again, "edit:<id>" or "status:<id>": the pressed
  // button unmounts, or the select was disabled while its change ran.
  const returnFocus = useRef<string | null>(null);
  // A new filter or search remounts the rows: close any open row so focus never jumps out of the search box.
  const closeRows = () => {
    setEditing(null);
    setConfirming(null);
    returnFocus.current = null;
  };
  useEffect(closeRows, [status, email]);
  const focusTarget = (key: string) => (element: HTMLElement | null) => {
    if (element && returnFocus.current === key && !element.matches(':disabled')) {
      element.focus();
      returnFocus.current = null;
    }
  };

  const queryClient = useQueryClient();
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
    queryKey: ['accounts', status, email],
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ first: String(PAGE_SIZE) });
      if (pageParam) query.set('after', pageParam);
      if (status) query.set('status', status);
      if (email) query.set('email', email);
      return api<Connection<Account>>(`/account/accounts?${query}`);
    },
    getNextPageParam: (page) => (page.pageInfo.hasNextPage ? (page.pageInfo.endCursor ?? undefined) : undefined),
  });

  // A new account is not in the projection yet: put it first in every loaded list it matches.
  const addRow = (account: Account) => {
    for (const [key, data] of queryClient.getQueriesData<InfiniteData<Connection<Account>>>({ queryKey: ['accounts'] })) {
      const [, byStatus, byEmail] = key as [string, string, string];
      const [first, ...rest] = data?.pages ?? [];
      if (!data || !first || (byStatus && byStatus !== account.status)) continue;
      if (byEmail && !account.email.toLowerCase().includes(byEmail.toLowerCase())) continue;
      if (data.pages.some((page) => page.edges.some((edge) => edge.node.id === account.id))) continue;
      queryClient.setQueryData(key, { ...data, pages: [{ ...first, edges: [{ node: account, cursor: account.id }, ...first.edges] }, ...rest] });
    }
  };

  const create = useMutation({
    mutationFn: (input: NewAccount) => api<Account>('/account/accounts', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: addRow,
  });
  // The account was deleted elsewhere (410): close its rows and refetch the list, which shows it as deleted.
  const onGone = (error: Error, id: string) => {
    if (!(error instanceof ApiError && error.status === 410)) return;
    setEditing((current) => (current === id ? null : current));
    setConfirming((current) => (current?.id === id ? null : current));
    listTitle.current?.focus();
    void queryClient.invalidateQueries({ queryKey: ['accounts'] });
  };
  // A finishing request closes (and returns focus to) only its own row, if that row is still open.
  const update = useMutation({
    mutationFn: ({ id, ...profile }: { id: string } & ProfileUpdate) =>
      api<Account>(`/account/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(profile) }),
    onSuccess: (account) => {
      replaceRow(account);
      setEditing((current) => {
        if (current !== account.id) return current;
        returnFocus.current = `edit:${account.id}`;
        return null;
      });
    },
    onError: (error, { id }) => onGone(error, id),
  });
  const changeStatus = useMutation({
    mutationFn: ({ id, next, reason }: { id: string; next: AccountStatus; reason: string }) =>
      api<Account>(`/account/accounts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: next, ...(reason ? { reason } : {}) }) }),
    onSuccess: (account) => {
      replaceRow(account);
      setConfirming((current) => {
        if (current?.id !== account.id) return current;
        returnFocus.current = `status:${account.id}`;
        return null;
      });
    },
    onError: (error, { id }) => onGone(error, id),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<Account>(`/account/accounts/${id}`, { method: 'DELETE' }),
    onSuccess: (account) => {
      replaceRow(account);
      setNotice(`Deleted ${account.username}.`);
      // The row's buttons are now disabled: keep focus on a stable place.
      listTitle.current?.focus();
    },
    onError: onGone,
  });
  // A new edit, status change or delete clears the errors of earlier ones (not of one still running).
  const clearRowErrors = () => {
    for (const mutation of [update, changeStatus, remove]) if (!mutation.isPending) mutation.reset();
    setNotice('');
  };
  const pendingFor = (mutation: { isPending: boolean; variables?: { id: string } | string }, id: string) =>
    mutation.isPending && (typeof mutation.variables === 'string' ? mutation.variables : mutation.variables?.id) === id;

  function cancelEdit(id: string) {
    returnFocus.current = `edit:${id}`;
    setEditing(null);
    update.reset();
  }
  function cancelStatusChange(id: string) {
    returnFocus.current = `status:${id}`;
    setConfirming(null);
    changeStatus.reset();
  }

  // Create errors show by the form (AccountForm).
  const error = accounts.error ?? update.error ?? changeStatus.error ?? remove.error;
  const rows = accounts.data?.pages.flatMap((page) => page.edges.map((edge) => edge.node)) ?? [];

  return (
    <div className="space-y-6">
      <PageTitle>Accounts</PageTitle>
      <Card>
        <CardHeader>
          <CardTitle>New account</CardTitle>
          <CardDescription>The new member can sign in a moment after the account is created.</CardDescription>
        </CardHeader>
        <AccountForm onSubmit={(input) => create.mutateAsync(input)} />
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle ref={listTitle} tabIndex={-1} className="outline-none">
            All accounts
          </CardTitle>
          <div className="flex flex-wrap items-start gap-2">
            <div className="space-y-1">
              <Input
                type="search"
                aria-label="Search by email"
                aria-describedby={searchTooShort ? 'email-search-hint' : undefined}
                placeholder="Search by email"
                className="w-56"
                maxLength={100}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {searchTooShort && (
                <p id="email-search-hint" className="text-xs text-muted-foreground">
                  Type at least 3 characters
                </p>
              )}
            </div>
            <Select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {ACCOUNT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {statusLabel(value)}
                </option>
              ))}
            </Select>
          </div>
        </CardHeader>
        {error && (
          <div className="mb-4 space-y-3">
            <Alert>{errorMessage(error)}</Alert>
            {accounts.isError && !accounts.data && (
              <Button variant="outline" onClick={() => void accounts.refetch()} disabled={accounts.isFetching}>
                {accounts.isFetching ? 'Loading…' : 'Try again'}
              </Button>
            )}
          </div>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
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
                  <LiveStatus>Loading…</LiveStatus>
                </TableCell>
              </tr>
            )}
            {accounts.isSuccess && rows.length === 0 && (
              <tr>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {status || email ? 'No accounts match.' : 'No accounts.'}
                </TableCell>
              </tr>
            )}
            {rows.flatMap((account) => [
              editing === account.id ? (
                <EditRow
                  key={account.id}
                  account={account}
                  pending={pendingFor(update, account.id)}
                  onSave={(profile) => update.mutate({ id: account.id, ...profile })}
                  onCancel={() => cancelEdit(account.id)}
                />
              ) : (
                <tr key={account.id}>
                  <TableCell>{account.username}</TableCell>
                  <TableCell>{account.email}</TableCell>
                  <TableCell>{[account.firstName, account.lastName].filter(Boolean).join(' ') || '—'}</TableCell>
                  <TableCell>
                    <Select
                      ref={focusTarget(`status:${account.id}`)}
                      aria-label={`Status for ${account.username}`}
                      className="h-8"
                      value={account.status}
                      disabled={changeStatus.isPending || account.status === 'DELETED'}
                      onChange={(event) => {
                        clearRowErrors();
                        setConfirming({ id: account.id, next: event.target.value as AccountStatus });
                      }}
                    >
                      {statusChoices(account.status).map((value) => (
                        <option key={value} value={value}>
                          {statusLabel(value)}
                        </option>
                      ))}
                    </Select>
                  </TableCell>
                  <TableCell className="space-x-2 text-right whitespace-nowrap">
                    <Button
                      ref={focusTarget(`edit:${account.id}`)}
                      aria-label={`Edit ${account.username}`}
                      size="sm"
                      variant="outline"
                      disabled={account.status === 'DELETED'}
                      onClick={() => {
                        clearRowErrors();
                        setEditing(account.id);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      aria-label={`Delete ${account.username}`}
                      size="sm"
                      variant="destructive"
                      disabled={remove.isPending || account.status === 'DELETED'}
                      onClick={() => {
                        if (!window.confirm(`Delete ${account.username}? They can no longer sign in.`)) return;
                        clearRowErrors();
                        remove.mutate(account.id);
                      }}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </tr>
              ),
              confirming?.id === account.id && (
                <tr key={`${account.id}-status`}>
                  <TableCell colSpan={5}>
                    <StatusChange
                      account={account}
                      next={confirming.next}
                      pending={pendingFor(changeStatus, account.id)}
                      onConfirm={(reason) => changeStatus.mutate({ id: account.id, next: confirming.next, reason })}
                      onCancel={() => cancelStatusChange(account.id)}
                    />
                  </TableCell>
                </tr>
              ),
            ])}
          </tbody>
        </Table>
        <div className="mt-4 flex justify-center">
          {accounts.hasNextPage && (
            <Button variant="outline" onClick={() => accounts.fetchNextPage()} disabled={accounts.isFetchingNextPage}>
              {accounts.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          )}
          <span role="status" className="sr-only">
            {accounts.isFetchingNextPage ? 'Loading more accounts…' : ''}
          </span>
        </div>
      </Card>
    </div>
  );
}

/** Inline edit of the name and phone number: Enter saves, Escape cancels (same limits as the /account form). */
function EditRow({
  account,
  pending,
  onSave,
  onCancel,
}: {
  account: Account;
  pending: boolean;
  onSave: (profile: ProfileUpdate) => void;
  onCancel: () => void;
}) {
  const [firstName, setFirstName] = useState(account.firstName ?? '');
  const [lastName, setLastName] = useState(account.lastName ?? '');
  const [phoneNumber, setPhoneNumber] = useState(account.phoneNumber ?? '');
  const firstInput = useRef<HTMLInputElement>(null);
  useEffect(() => firstInput.current?.focus(), []);

  const save = () => !pending && onSave(toProfileUpdate({ firstName, lastName, phoneNumber }, account.phoneNumber));
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter that ends an IME composition is not a save.
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      save();
    } else if (event.key === 'Escape' && !pending) {
      event.preventDefault();
      onCancel();
    }
  };

  return (
    <tr>
      <TableCell>{account.username}</TableCell>
      <TableCell>{account.email}</TableCell>
      <TableCell>
        <div className="flex min-w-72 flex-wrap gap-2">
          <Input ref={firstInput} aria-label="First name" className="w-32 flex-1" maxLength={100} value={firstName} onChange={(event) => setFirstName(event.target.value)} onKeyDown={onKeyDown} />
          <Input aria-label="Last name" className="w-32 flex-1" maxLength={100} value={lastName} onChange={(event) => setLastName(event.target.value)} onKeyDown={onKeyDown} />
          <Input
            aria-label="Phone number"
            title={PHONE_HINT}
            placeholder="+44 20 7946 0958"
            type="tel"
            className="w-full"
            maxLength={32}
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
      </TableCell>
      <TableCell>
        <Badge variant={statusVariant(account.status)}>{statusLabel(account.status)}</Badge>
      </TableCell>
      <TableCell className="space-x-2 text-right whitespace-nowrap">
        <Button size="sm" disabled={pending} onClick={save}>
          {pending ? 'Saving…' : 'Save'}
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </TableCell>
    </tr>
  );
}

/** Asks before a status change, with an optional reason for the audit log. Enter confirms, Escape cancels. */
function StatusChange({
  account,
  next,
  pending,
  onConfirm,
  onCancel,
}: {
  account: Account;
  next: AccountStatus;
  pending: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const reasonInput = useRef<HTMLInputElement>(null);
  useEffect(() => reasonInput.current?.focus(), []);
  const consequence = next === 'ACTIVE' ? 'They can sign in.' : 'They can no longer sign in.';
  const id = `status-reason-${account.id}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) onConfirm(String(new FormData(event.currentTarget).get('reason') ?? '').trim());
  }

  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
      <p className="basis-full text-sm">
        Change {account.username} from {statusLabel(account.status)} to {statusLabel(next)}? {consequence}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor={id}>Reason (optional)</Label>
        <Input
          ref={reasonInput}
          id={id}
          name="reason"
          className="w-64"
          maxLength={500}
          onKeyDown={(event) => {
            // Enter that ends an IME composition is not a confirm.
            if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
            if (event.key === 'Escape' && !pending) {
              event.preventDefault();
              onCancel();
            }
          }}
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Changing…' : 'Change status'}
      </Button>
      <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}
