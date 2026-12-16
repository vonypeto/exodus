import { redirect } from '@tanstack/react-router';
import { session } from '@/lib/session';

/** `/login` and `/register`: a signed-in user goes home (and from there by role). */
export function requireGuest() {
  if (session.user()) throw redirect({ to: '/' });
}
