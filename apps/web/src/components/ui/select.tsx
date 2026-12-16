import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A native `<select>` styled like `Input`. Give it a `Label` or an `aria-label`; pass `h-8` for table rows. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-9 rounded-md border border-input bg-background px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
}
