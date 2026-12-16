import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { PageTitle } from '@/components/page-title';
import { Card, CardDescription, CardHeader } from '@/components/ui/card';
import { registerAndSignIn } from '@/features/auth/auth-api';
import { RegisterForm } from '@/features/auth/register-form';
import { requireGuest } from '@/features/auth/require-guest';

export const Route = createFileRoute('/register')({ beforeLoad: () => requireGuest(), component: RegisterPage });

function RegisterPage() {
  const navigate = useNavigate();
  return (
    <Card className="mx-auto max-w-sm">
      <CardHeader>
        <PageTitle className="text-lg">Create an account</PageTitle>
        <CardDescription>
          Already registered? <Link to="/login" className="text-primary underline">Sign in</Link>
        </CardDescription>
      </CardHeader>
      <RegisterForm
        onSubmit={async (values) => {
          await registerAndSignIn(values);
          await navigate({ to: '/account' });
        }}
      />
    </Card>
  );
}
