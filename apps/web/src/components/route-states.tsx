import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { errorMessage } from '@/lib/api';
import { PageTitle } from './page-title';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardDescription, CardHeader } from './ui/card';

/** Root `notFoundComponent`: any unknown address. */
export function NotFound() {
  return (
    <Card className="mx-auto max-w-sm">
      <CardHeader>
        <PageTitle className="text-lg">Page not found</PageTitle>
        <CardDescription>The address may be mistyped, or the page no longer exists.</CardDescription>
      </CardHeader>
      <Link to="/" className="text-sm text-primary underline">
        Go to the home page
      </Link>
    </Card>
  );
}

/** Router `defaultErrorComponent`: an error no page handled itself. */
export function PageError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <Card className="mx-auto max-w-sm">
      <CardHeader>
        <PageTitle className="text-lg">Something went wrong</PageTitle>
      </CardHeader>
      <div className="space-y-4">
        <Alert>{errorMessage(error)}</Alert>
        <Button onClick={() => void router.invalidate()}>Try again</Button>
      </div>
    </Card>
  );
}

/** Router `defaultPendingComponent`: shown when a page takes over a second to load. */
export function PageLoading() {
  return (
    <Card className="mx-auto max-w-sm">
      <p role="status" className="text-sm text-muted-foreground">
        Loading…
      </p>
    </Card>
  );
}
