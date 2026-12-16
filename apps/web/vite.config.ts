/// <reference types="vitest/config" />
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const root = path.dirname(new URL(import.meta.url).pathname);

// Same paths as production (nginx): /api/auth -> auth, /api/account -> account, /api/report -> report.
const api = (target: string, prefix: string) => ({
  target,
  changeOrigin: true,
  rewrite: (url: string) => url.replace(prefix, ''),
});

export default defineConfig({
  root,
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true, routesDirectory: `${root}/src/routes`, generatedRouteTree: `${root}/src/route-tree.gen.ts` }),
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': `${root}/src` } },
  server: {
    port: 3000,
    proxy: {
      '/api/auth': api(process.env['AUTH_URL'] ?? 'http://localhost:3002', '/api/auth'),
      '/api/account': api(process.env['ACCOUNT_URL'] ?? 'http://localhost:3001', '/api/account'),
      '/api/report': api(process.env['REPORT_URL'] ?? 'http://localhost:3003', '/api/report'),
    },
  },
  build: { outDir: path.resolve(root, '../../dist/web'), emptyOutDir: true },
  test: {
    environment: 'jsdom',
    // Tests live outside src, like the services' apps/<service>/tests.
    setupFiles: [`${root}/tests/setup.ts`],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
