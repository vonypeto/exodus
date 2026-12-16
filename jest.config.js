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

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/apps', '<rootDir>/packages'],
  testMatch: ['**/*.spec.ts', '**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  // ESM-only dependencies that must be transformed to CommonJS for Jest.
  transformIgnorePatterns: ['/node_modules/(?!.*@faker-js/)'],
  moduleNameMapper: moduleNameMapper(compilerOptions.paths),
  transform: {
    '^.+\\.(t|j)s$': [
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
