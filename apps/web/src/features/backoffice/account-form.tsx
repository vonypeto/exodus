import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';

// Mirrors CreateMemberDto (account service).
const schema = z.object({
  email: z.email(),
  username: z.string().regex(/^[a-zA-Z0-9_.-]{3,32}$/, '3–32 letters, digits, _ . -'),
  password: z.string().min(12, 'At least 12 characters').max(128),
});

export type NewAccount = z.infer<typeof schema>;

export function AccountForm({ onSubmit, pending }: { onSubmit: (input: NewAccount) => Promise<unknown>; pending: boolean }) {
  const form = useForm<NewAccount>({ resolver: zodResolver(schema), defaultValues: { email: '', username: '', password: '' } });
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-3 sm:grid-cols-4 sm:items-start"
      onSubmit={form.handleSubmit(async (input) => {
        await onSubmit(input);
        form.reset();
      })}
    >
      <FormField id="new-email" label="Email" type="email" error={errors.email?.message} {...form.register('email')} />
      <FormField id="new-username" label="Username" error={errors.username?.message} {...form.register('username')} />
      <FormField
        id="new-password"
        label="Password"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <Button type="submit" className="sm:mt-6" disabled={pending}>
        {pending ? 'Creating…' : 'Create account'}
      </Button>
    </form>
  );
}
