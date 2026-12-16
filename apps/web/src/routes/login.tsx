import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { PageTitle } from '@/components/page-title';
import { Alert } from '@/components/ui/alert';
import { Card, CardDescription, CardHeader } from '@/components/ui/card';
import { signIn } from '@/features/auth/auth-api';
import { LoginForm } from '@/features/auth/login-form';
import { requireGuest } from '@/features/auth/require-guest';
import type { SessionEndReason } from '@/lib/api';

const ENDED: Record<SessionEndReason, string> = {
  expired: 'Your session has ended. Sign in again.',
  disabled: 'This account is disabled. Contact an administrator.',
};

export const Route = createFileRoute('/login')({
  // `?ended=expired|disabled`: the session ended (failed token refresh, see router.tsx).
  validateSearch: (search: Record<string, unknown>): { ended?: SessionEndReason } =>
    search['ended'] === 'expired' || search['ended'] === 'disabled' ? { ended: search['ended'] } : {},
  beforeLoad: () => requireGuest(),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { ended } = Route.useSearch();
  return (
    <Card className="mx-auto max-w-sm">
      <CardHeader>
        <PageTitle className="text-lg">Sign in</PageTitle>
        <CardDescription>
          No account? <Link to="/register" className="text-primary underline">Create one</Link>
        </CardDescription>
      </CardHeader>
      {ended && <Alert className="mb-4">{ENDED[ended]}</Alert>}
      <LoginForm
        onSubmit={async ({ identifier, password }) => {
          await signIn(identifier, password);
          await navigate({ to: '/' });
        }}
      />
    </Card>
  );
}
