import { useEffect, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * The page's one `h1`; also sets the tab title to "<title> · Exodus". It can take focus so the router
 * can move focus to it after a navigation (`focusPageTitle`, called from `router.tsx`).
 */
export function PageTitle({ className, children, ...props }: Omit<ComponentProps<'h1'>, 'children'> & { children: string }) {
  useEffect(() => {
    document.title = `${children} · Exodus`;
  }, [children]);
  return (
    <h1 tabIndex={-1} className={cn('text-2xl font-semibold outline-none', className)} {...props}>
      {children}
    </h1>
  );
}

export function focusPageTitle() {
  document.querySelector<HTMLElement>('main h1')?.focus();
}
