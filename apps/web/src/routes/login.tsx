import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { signIn } from '@/features/auth/auth-api';
import { LoginForm } from '@/features/auth/login-form';

export const Route = createFileRoute('/login')({ component: LoginPage });

function LoginPage() {
  const navigate = useNavigate();
  return (
    <Card className="mx-auto max-w-sm">
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          No account? <Link to="/register" className="text-primary underline">Create one</Link>
        </CardDescription>
      </CardHeader>
      <LoginForm
        onSubmit={async ({ identifier, password }) => {
          await signIn(identifier, password);
          await navigate({ to: '/' });
        }}
      />
    </Card>
  );
}
