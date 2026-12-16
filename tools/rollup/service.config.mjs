// Shared Rollup build for every NestJS service (DRY): one CommonJS bundle per app,
// workspace packages (@exodus/*) bundled in, npm dependencies kept external.
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import swc from 'rollup-plugin-swc3';
import { existsSync, readFileSync } from 'fs';
import { copyFile, mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));

/** Resolves the tsconfig `paths` aliases (single source of truth for imports). */
function workspaceAliases() {
  const { paths } = readJson('tsconfig.base.json').compilerOptions;
  const exact = new Map();
  const prefixes = [];
  for (const [alias, [target]] of Object.entries(paths)) {
    if (alias.endsWith('/*')) prefixes.push([alias.slice(0, -1), target.slice(0, -1)]);
    else exact.set(alias, target);
  }
  const withExtension = (file) =>
    [file, `${file}.ts`, `${file}/index.ts`].find((candidate) => existsSync(candidate)) ?? null;

  return {
    name: 'workspace-aliases',
    resolveId(source) {
      if (exact.has(source)) return path.join(root, exact.get(source));
      for (const [prefix, target] of prefixes) {
        if (source.startsWith(prefix)) {
          return withExtension(path.join(root, target, source.slice(prefix.length)));
        }
      }
      return null;
    },
  };
}

/** Copies files (e.g. the Dockerfile) next to the bundle once it is written. */
function copyFiles(files, outDir) {
  return {
    name: 'copy-files',
    async writeBundle() {
      await mkdir(outDir, { recursive: true });
      await Promise.all(files.map((file) => copyFile(file, path.join(outDir, path.basename(file)))));
    },
  };
}

/** Production package.json for the image: runtime dependencies only. */
function productionManifest(name, outDir) {
  const pkg = readJson('package.json');
  const dependencies = Object.fromEntries(
    Object.entries(pkg.dependencies ?? {}).filter(([, version]) => !version.startsWith('workspace:'))
  );
  return {
    name: 'production-manifest',
    async writeBundle() {
      await writeFile(
        path.join(outDir, 'package.json'),
        JSON.stringify({ name: `@exodus/${name}`, private: true, main: 'main.js', dependencies }, null, 2)
      );
    },
  };
}

/**
 * @param {{ name: string; appDir: string }} options
 *   name   service name (`dist/<name>`), appDir the app folder (pass `import.meta.url`'s dir).
 */
export function createServiceConfig({ name, appDir }) {
  const outDir = path.join(root, 'dist', name);
  const npmDependencies = Object.keys(readJson('package.json').dependencies ?? {});
  const isExternal = (id) =>
    id.startsWith('node:') ||
    npmDependencies.some((dependency) => id === dependency || id.startsWith(`${dependency}/`)) ||
    /node_modules/.test(id);

  return {
    input: path.join(appDir, 'src/main.ts'),
    output: {
      dir: outDir,
      format: 'cjs',
      sourcemap: true,
      entryFileNames: 'main.js',
      // Honour `__esModule` on external CJS packages (ioredis, decimal.js…), matching
      // TypeScript's esModuleInterop; 'default' breaks default-exported classes.
      interop: 'auto',
    },
    external: isExternal,
    plugins: [
      workspaceAliases(),
      nodeResolve({ preferBuiltins: true, extensions: ['.ts', '.js', '.json'] }),
      swc({
        // Decorator + metadata emit is read from tsconfig (experimentalDecorators,
        // emitDecoratorMetadata). Without it Nest DI silently breaks at runtime.
        tsconfig: path.join(root, 'tsconfig.base.json'),
        jsc: {
          parser: { syntax: 'typescript', decorators: true },
          transform: { legacyDecorator: true, decoratorMetadata: true },
          target: 'es2022',
          keepClassNames: true,
        },
        module: { type: 'es6' },
      }),
      commonjs({ extensions: ['.js', '.ts'] }),
      json(),
      copyFiles([path.join(appDir, 'Dockerfile')], outDir),
      productionManifest(name, outDir),
    ],
  };
}
