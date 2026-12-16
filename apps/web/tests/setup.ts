import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Most files run in jsdom; styles.test.ts runs in node (no window).
const browser = typeof window !== 'undefined';

// jsdom has no scrolling; the router's scroll restoration calls it after each navigation.
if (browser) window.scrollTo = () => undefined;

afterEach(() => {
  cleanup();
  if (browser) sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
