import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { session } from '@/lib/session';
import type { Account } from '@/lib/types';

const meQuery = { queryKey: ['account', 'me'], queryFn: () => api<Account>('/account/accounts/me') };

export const Route = createFileRoute('/account')({
  beforeLoad: () => {
    if (!session.get()) throw redirect({ to: '/login' });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(meQuery),
  component: AccountPage,
});

function AccountPage() {
  const { data: account } = useSuspenseQuery(meQuery);
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);

  const update = useMutation({
    mutationFn: (profile: Pick<Account, 'firstName' | 'lastName'>) =>
      api<Account>('/account/accounts/me', { method: 'PATCH', body: JSON.stringify(profile) }),
    onSuccess: (updated) => {
      queryClient.setQueryData(meQuery.queryKey, updated);
      setSaved(true);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaved(false);
    update.mutate({ firstName: String(data.get('firstName') ?? ''), lastName: String(data.get('lastName') ?? '') });
  }

  return (
    <Card className="max-w-lg">
      <CardHeader>
        <CardTitle>{account.username}</CardTitle>
        <CardDescription>
          {account.email} · <Badge variant={account.status === 'ACTIVE' ? 'success' : 'warning'}>{account.status}</Badge>
        </CardDescription>
      </CardHeader>
      <form onSubmit={submit} className="space-y-4">
        {update.error && <Alert>{update.error.message}</Alert>}
        <FormField id="firstName" name="firstName" label="First name" defaultValue={account.firstName} maxLength={100} />
        <FormField id="lastName" name="lastName" label="Last name" defaultValue={account.lastName} maxLength={100} />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? 'Saving…' : 'Save'}
          </Button>
          {saved && <span className="text-sm text-muted-foreground">Saved</span>}
        </div>
      </form>
    </Card>
  );
}
