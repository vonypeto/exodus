import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { LiveStatus } from '@/components/live-status';
import { PageTitle } from '@/components/page-title';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader } from '@/components/ui/card';
import { api, errorMessage } from '@/lib/api';
import { statusLabel, statusVariant } from '@/lib/labels';
import { PHONE_HINT, toProfileUpdate, type ProfileUpdate } from '@/lib/profile';
import { session } from '@/lib/session';
import type { Account } from '@/lib/types';

const meQuery = { queryKey: ['account', 'me'], queryFn: () => api<Account>('/account/accounts/me') };

export const Route = createFileRoute('/account')({
  beforeLoad: () => {
    if (!session.get()) throw redirect({ to: '/login' });
  },
  // Start the request early; the page shows its own loading and error states.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
  },
  component: AccountPage,
});

function AccountPage() {
  const me = useQuery(meQuery);

  return (
    <Card className="max-w-lg">
      <CardHeader>
        <PageTitle className="text-lg">Your account</PageTitle>
        {me.data && (
          <CardDescription>
            {me.data.username} · {me.data.email} · <Badge variant={statusVariant(me.data.status)}>{statusLabel(me.data.status)}</Badge>
          </CardDescription>
        )}
      </CardHeader>
      {me.isPending && <LiveStatus className="block text-sm text-muted-foreground">Loading…</LiveStatus>}
      {me.isError && !me.data && (
        <div className="space-y-4">
          <Alert>{errorMessage(me.error)}</Alert>
          <Button onClick={() => void me.refetch()} disabled={me.isFetching}>
            {me.isFetching ? 'Loading…' : 'Try again'}
          </Button>
        </div>
      )}
      {/* A failed background refresh keeps the form (and any unsaved edits). */}
      {me.isError && me.data && (
        <p className="mb-4 text-sm text-muted-foreground">Showing the last loaded details. {errorMessage(me.error)}</p>
      )}
      {me.data && <ProfileForm account={me.data} />}
    </Card>
  );
}

function ProfileForm({ account }: { account: Account }) {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);

  const update = useMutation({
    mutationFn: (profile: ProfileUpdate) => api<Account>('/account/accounts/me', { method: 'PATCH', body: JSON.stringify(profile) }),
    onSuccess: (updated) => {
      queryClient.setQueryData(meQuery.queryKey, updated);
      setSaved(true);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? '');
    setSaved(false);
    update.mutate(
      toProfileUpdate({ firstName: field('firstName'), lastName: field('lastName'), phoneNumber: field('phoneNumber') }, account.phoneNumber)
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {update.error && <Alert>{errorMessage(update.error)}</Alert>}
      <FormField id="firstName" name="firstName" label="First name" defaultValue={account.firstName} maxLength={100} autoComplete="given-name" />
      <FormField id="lastName" name="lastName" label="Last name" defaultValue={account.lastName} maxLength={100} autoComplete="family-name" />
      <FormField
        id="phoneNumber"
        name="phoneNumber"
        label="Phone number"
        type="tel"
        autoComplete="tel"
        defaultValue={account.phoneNumber ?? ''}
        maxLength={32}
        hint={PHONE_HINT}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
        {/* Always rendered so screen readers announce "Saved" when it appears. */}
        <span role="status" className="text-sm text-muted-foreground">
          {saved ? 'Saved' : ''}
        </span>
      </div>
    </form>
  );
}
