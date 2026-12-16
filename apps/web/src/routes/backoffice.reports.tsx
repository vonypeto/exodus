import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { LiveStatus } from '@/components/live-status';
import { PageTitle } from '@/components/page-title';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { requireAdmin } from '@/features/backoffice/require-admin';
import { api, errorMessage } from '@/lib/api';
import { ACCOUNT_STATUSES, actionLabel, actionVariant, formatChanges, statusLabel } from '@/lib/labels';
import type { AccountSummary, AuditEntry, Connection } from '@/lib/types';

/** Backoffice reports (report service): admins only, behind the `admin-reports` feature flag. */
export const Route = createFileRoute('/backoffice/reports')({
  beforeLoad: ({ context }) => requireAdmin(context, 'admin-reports'),
  component: ReportsPage,
});

function ReportsPage() {
  const [days, setDays] = useState(30);
  const summary = useQuery({
    queryKey: ['reports', 'summary', days],
    queryFn: () => api<AccountSummary>(`/report/reports/accounts/summary?days=${days}`),
  });
  const audit = useInfiniteQuery({
    queryKey: ['reports', 'audit'],
    initialPageParam: '',
    queryFn: ({ pageParam }) => api<Connection<AuditEntry>>(`/report/reports/audit?first=20${pageParam ? `&after=${pageParam}` : ''}`),
    getNextPageParam: (page) => (page.pageInfo.hasNextPage ? (page.pageInfo.endCursor ?? undefined) : undefined),
  });

  const peak = Math.max(1, ...(summary.data?.registrationsByDay.map((day) => day.count) ?? []));
  const entries = audit.data?.pages.flatMap((page) => page.edges.map((edge) => edge.node)) ?? [];
  const error = summary.error ?? audit.error;

  return (
    <div className="space-y-6">
      <PageTitle>Reports</PageTitle>
      {error && <Alert>{errorMessage(error)}</Alert>}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Accounts" value={summary.data?.total} />
        {ACCOUNT_STATUSES.map((status) => (
          <Stat key={status} label={statusLabel(status)} value={summary.data ? (summary.data.byStatus[status] ?? 0) : undefined} />
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="space-y-1">
            <CardTitle>Registrations per day</CardTitle>
            <CardDescription>New accounts per day (UTC).</CardDescription>
          </div>
          <Select aria-label="Period" value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {[7, 30, 90].map((value) => (
              <option key={value} value={value}>
                Last {value} days
              </option>
            ))}
          </Select>
        </CardHeader>
        {summary.isPending && (
          <LiveStatus className="block text-sm text-muted-foreground">Loading…</LiveStatus>
        )}
        {summary.data?.registrationsByDay.length === 0 && <p className="text-sm text-muted-foreground">No registrations in this period.</p>}
        <ul className="space-y-1.5">
          {summary.data?.registrationsByDay.map(({ day, count }) => (
            <li key={day} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3 text-sm">
              <span className="text-muted-foreground tabular-nums">{day}</span>
              <span className="h-2.5 rounded-full bg-primary" style={{ width: `${(count / peak) * 100}%` }} />
              <span className="text-right tabular-nums">{count}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audit log</CardTitle>
          <CardDescription>Every change to an account, newest first. A change can take a few seconds to appear.</CardDescription>
        </CardHeader>
        <Table>
          <thead>
            <tr>
              <TableHead>When</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>By</TableHead>
              <TableHead>Changes</TableHead>
            </tr>
          </thead>
          <tbody>
            {audit.isPending && (
              <tr>
                <TableCell colSpan={5} className="text-muted-foreground">
                  <LiveStatus>Loading…</LiveStatus>
                </TableCell>
              </tr>
            )}
            {audit.isSuccess && entries.length === 0 && (
              <tr>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No changes yet.
                </TableCell>
              </tr>
            )}
            {entries.map((entry) => (
              <tr key={entry.id}>
                <TableCell className="whitespace-nowrap tabular-nums">{new Date(entry.at).toLocaleString()}</TableCell>
                <TableCell>
                  <Badge variant={actionVariant(entry.action)}>{actionLabel(entry.action)}</Badge>
                </TableCell>
                <TableCell className="font-mono text-xs">{entry.target}</TableCell>
                <TableCell className="font-mono text-xs">{entry.actor ?? 'Self'}</TableCell>
                <TableCell className="min-w-48 wrap-anywhere">{formatChanges(entry.changes)}</TableCell>
              </tr>
            ))}
          </tbody>
        </Table>
        <div className="mt-4 flex justify-center">
          {audit.hasNextPage && (
            <Button variant="outline" onClick={() => audit.fetchNextPage()} disabled={audit.isFetchingNextPage}>
              {audit.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          )}
          <span role="status" className="sr-only">
            {audit.isFetchingNextPage ? 'Loading more changes…' : ''}
          </span>
        </div>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value ?? '—'}</p>
    </Card>
  );
}
