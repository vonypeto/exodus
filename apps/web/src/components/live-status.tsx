import { useEffect, useState } from 'react';

/**
 * A polite live region (`role="status"`). It mounts empty and gets its text right after, because screen
 * readers announce changes to a region that already exists, not a region that appears with its text.
 */
export function LiveStatus({ children, className }: { children: string; className?: string }) {
  const [text, setText] = useState('');
  useEffect(() => setText(children), [children]);
  return (
    <span role="status" className={className}>
      {text}
    </span>
  );
}
