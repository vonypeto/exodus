import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { PASSWORD_HINT, registerSchema } from '@/features/auth/register-form';
import { errorMessage } from '@/lib/api';
import type { Account } from '@/lib/types';

// Mirrors CreateMemberDto (account service): the register rules plus roles (one role per account here).
const schema = registerSchema.extend({ role: z.enum(['MEMBER', 'ADMIN']) });

type Values = z.infer<typeof schema>;
export type NewAccount = Omit<Values, 'role'> & { roles: Values['role'][] };

/** Backoffice "New account": shows its own error and success next to the form. */
export function AccountForm({ onSubmit }: { onSubmit: (input: NewAccount) => Promise<Account> }) {
  const [error, setError] = useState<string>();
  const [created, setCreated] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', username: '', password: '', role: 'MEMBER' },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ role, ...values }) => {
    setError(undefined);
    setCreated(undefined);
    try {
      const account = await onSubmit({ ...values, roles: [role] });
      setCreated(account.username);
      form.reset();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  });

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-4 sm:items-start">
        <FormField id="new-email" label="Email" type="email" error={errors.email?.message} {...form.register('email')} />
        <FormField id="new-username" label="Username" error={errors.username?.message} {...form.register('username')} />
        <FormField
          id="new-password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          error={errors.password?.message}
          {...form.register('password')}
        />
        <div className="space-y-1.5">
          <Label htmlFor="new-role">Role</Label>
          <Select id="new-role" className="w-full" {...form.register('role')}>
            <option value="MEMBER">Member</option>
            <option value="ADMIN">Admin</option>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating…' : 'Create account'}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {created && `Created ${created}. They can sign in in a moment.`}
        </p>
      </div>
    </form>
  );
}
