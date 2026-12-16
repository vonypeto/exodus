/* eslint-disable @typescript-eslint/no-require-imports */
const { compilerOptions } = require('./tsconfig.base.json');

/** Maps every tsconfig path alias (single source of truth) to a Jest module mapper. */
function moduleNameMapper(paths) {
  const mapper = {};
  for (const [alias, [target]] of Object.entries(paths)) {
    const pattern = `^${alias.replace('/*', '/(.*)')}$`;
    mapper[pattern] = `<rootDir>/${target.replace('/*', '/$1')}`;
  }
  return mapper;
}

/** Package scopes/names published as ES modules only (path segments in node_modules). */
const ESM_ONLY_PACKAGES = [
  '@faker-js',
  '@nestjs',
  '@open-draft',
  'commander',
  'eventemitter3',
  'jose',
  'p-queue',
  'p-timeout',
];

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  // Integration fixtures boot a whole Nest app per test. With several apps running at
  // once in one worker, request bodies are occasionally cut off (400 from body-parser);
  // one app at a time per worker never fails. Files still run in parallel across workers.
  maxConcurrency: 1,
  roots: ['<rootDir>/apps', '<rootDir>/packages'],
  testMatch: ['**/*.spec.ts', '**/*.test.ts'],
  // apps/web has its own runner (Vitest): `pnpm nx test @exodus/web`.
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/apps/web/'],
  // ESM-only dependencies that Jest's module loader cannot `require()` yet, so
  // they are transformed to CommonJS (Node 24 itself loads them natively).
  transformIgnorePatterns: [`/node_modules/(?!.*(${ESM_ONLY_PACKAGES.join('|')})/)`],
  moduleNameMapper: moduleNameMapper(compilerOptions.paths),
  transform: {
    '^.+\\.(t|j|mj)s$': [
      '@swc/jest',
      {
        jsc: {
          parser: { syntax: 'typescript', decorators: true },
          transform: { legacyDecorator: true, decoratorMetadata: true },
          target: 'es2022',
          keepClassNames: true,
        },
        module: { type: 'commonjs' },
      },
    ],
  },
  testTimeout: 30_000,
};
