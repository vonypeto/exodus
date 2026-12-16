import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { requireAdmin } from '@/features/backoffice/require-admin';
import { api } from '@/lib/api';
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

  return (
    <div className="space-y-6">
      {(summary.error ?? audit.error) && <Alert>{(summary.error ?? audit.error)?.message}</Alert>}

      <div className="grid gap-4 sm:grid-cols-5">
        <Stat label="Accounts" value={summary.data?.total} />
        {(['ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'] as const).map((status) => (
          <Stat key={status} label={status.toLowerCase()} value={summary.data ? (summary.data.byStatus[status] ?? 0) : undefined} />
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Registrations per day</CardTitle>
            <CardDescription>Aggregated in the database (MongoDB $facet / PostgreSQL GROUP BY).</CardDescription>
          </div>
          <select
            aria-label="Period"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            {[7, 30, 90].map((value) => (
              <option key={value} value={value}>
                Last {value} days
              </option>
            ))}
          </select>
        </CardHeader>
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
          <CardDescription>Every account change, sent as an AuditLogged async event and stored by the report service.</CardDescription>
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
            {entries.map((entry) => (
              <tr key={entry.id}>
                <TableCell className="whitespace-nowrap tabular-nums">{new Date(entry.at).toLocaleString()}</TableCell>
                <TableCell>
                  <Badge variant={entry.action === 'account.deleted' ? 'warning' : 'default'}>{entry.action}</Badge>
                </TableCell>
                <TableCell className="font-mono text-xs">{entry.target}</TableCell>
                <TableCell className="font-mono text-xs">{entry.actor ?? 'self'}</TableCell>
                <TableCell className="font-mono text-xs">{JSON.stringify(entry.changes)}</TableCell>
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
        </div>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <Card className="p-4">
      <p className="text-xs capitalize text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value ?? '—'}</p>
    </Card>
  );
}
