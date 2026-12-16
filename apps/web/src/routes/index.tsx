import { createFileRoute, redirect } from '@tanstack/react-router';
import { session } from '@/lib/session';

/** Home: admins land in the backoffice, members on their account. */
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    const user = session.user();
    if (!user) throw redirect({ to: '/login' });
    throw redirect({ to: user.roles.includes('ADMIN') ? '/backoffice/accounts' : '/account' });
  },
});
