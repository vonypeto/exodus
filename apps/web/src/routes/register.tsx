import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { registerAndSignIn } from '@/features/auth/auth-api';
import { RegisterForm } from '@/features/auth/register-form';

export const Route = createFileRoute('/register')({ component: RegisterPage });

function RegisterPage() {
  const navigate = useNavigate();
  return (
    <Card className="mx-auto max-w-sm">
      <CardHeader>
        <CardTitle>Create an account</CardTitle>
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
