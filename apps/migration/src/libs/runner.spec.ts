import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { MigrationRunner, toMigrationFileName } from './runner';
import { MigrationContext, MigrationModule, MigrationStore } from './types';

class InMemoryStore implements MigrationStore {
  readonly names: string[] = [];
  locked = false;
  async lock() {
    if (this.locked) throw new Error('locked');
    this.locked = true;
  }
  async unlock() {
    this.locked = false;
  }
  async applied() {
    return [...this.names].sort();
  }
  async markApplied(name: string) {
    this.names.push(name);
  }
  async markReverted(name: string) {
    this.names.splice(this.names.indexOf(name), 1);
  }
  async close() {
    return undefined;
  }
}

const context = { log: () => undefined } as unknown as MigrationContext;

async function setup(files: string[]) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'migrations-'));
  for (const file of files) await fs.writeFile(path.join(directory, file), '');
  const calls: string[] = [];
  const loader = async (file: string): Promise<MigrationModule> => ({
    up: async () => void calls.push(`up:${path.basename(file)}`),
    down: async () => void calls.push(`down:${path.basename(file)}`),
  });
  const store = new InMemoryStore();
  return { runner: new MigrationRunner(directory, store, context, loader), store, calls };
}

describe('MigrationRunner', () => {
  test('names files <unix-timestamp>-<kebab-name>.ts', () => {
    const name = toMigrationFileName('Add Locale to Credentials!', new Date('2026-12-16T00:00:00Z'));
    expect(name).toBe('1797379200-add-locale-to-credentials.ts');
  });

  test('applies pending migrations in timestamp order, once', async () => {
    const { runner, calls } = await setup(['1797388860-b.ts', '1797388800-a.ts']);

    expect(await runner.up()).toEqual(['1797388800-a.ts', '1797388860-b.ts']);
    expect(await runner.up()).toEqual([]);
    expect(calls).toEqual(['up:1797388800-a.ts', 'up:1797388860-b.ts']);
  });

  test('down reverts only the latest migration and checks the expected name', async () => {
    const { runner, calls } = await setup(['1797388800-a.ts', '1797388860-b.ts']);
    await runner.up();

    await expect(runner.down('1797388800-a.ts')).rejects.toThrow('not the latest');
    expect(await runner.down()).toBe('1797388860-b.ts');
    expect(calls.at(-1)).toBe('down:1797388860-b.ts');
    expect((await runner.status()).pending).toEqual(['1797388860-b.ts']);
  });

  test('rejects badly named files and concurrent runs', async () => {
    const bad = await setup(['add-users.ts']);
    await expect(bad.runner.up()).rejects.toThrow('invalid migration file names');

    const { runner, store } = await setup(['1797388800-a.ts']);
    store.locked = true;
    await expect(runner.up()).rejects.toThrow('locked');
  });
});
