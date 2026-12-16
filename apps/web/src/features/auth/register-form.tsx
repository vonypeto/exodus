import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';

/** Same rules as the account service's RegisterMemberDto; the backoffice create form reuses them. */
export const registerSchema = z.object({
  email: z.email('Enter a valid email').max(254, 'At most 254 characters'),
  username: z.string().regex(/^[a-zA-Z0-9_.-]{3,32}$/, '3–32 characters: letters, digits, _ . -'),
  password: z.string().min(12, 'At least 12 characters').max(128, 'At most 128 characters'),
});

/** Shown under every new-password field before any submit. */
export const PASSWORD_HINT = 'At least 12 characters.';

export type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterForm({ onSubmit }: { onSubmit: (values: RegisterValues) => Promise<void> }) {
  const [error, setError] = useState<string>();
  const form = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), defaultValues: { email: '', username: '', password: '' } });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    await onSubmit(values).catch((cause: unknown) => setError(errorMessage(cause)));
  });

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Alert>{error}</Alert>}
      <FormField id="email" label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register('email')} />
      <FormField id="username" label="Username" autoComplete="username" error={errors.username?.message} {...form.register('username')} />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        error={errors.password?.message}
        {...form.register('password')}
      />
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  );
}
