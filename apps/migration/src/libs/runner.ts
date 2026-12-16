import { promises as fs } from 'fs';
import path from 'path';
import { MigrationContext, MigrationModule, MigrationStore } from './types';

/** Opexa convention: `<unix-timestamp>-<kebab-case-name>.ts`, applied in timestamp order. */
export const MIGRATION_FILE = /^(\d{10})-([a-z0-9]+(?:-[a-z0-9]+)*)\.ts$/;

export type Loader = (file: string) => Promise<MigrationModule>;

const defaultLoader: Loader = async (file) => import(file) as Promise<MigrationModule>;

export function toMigrationFileName(name: string, now = new Date()): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!slug) throw new Error('migration name must contain letters or digits');
  return `${Math.floor(now.getTime() / 1000)}-${slug}.ts`;
}

/** Applies and reverts migrations from one folder against one tracking store. */
export class MigrationRunner {
  constructor(
    private readonly directory: string,
    private readonly store: MigrationStore,
    private readonly context: MigrationContext,
    private readonly loader: Loader = defaultLoader
  ) {}

  async files(): Promise<string[]> {
    const entries = await fs.readdir(this.directory).catch(() => [] as string[]);
    const invalid = entries.filter((file) => file.endsWith('.ts') && !MIGRATION_FILE.test(file));
    if (invalid.length > 0) {
      throw new Error(`invalid migration file names: ${invalid.join(', ')}`);
    }
    return entries.filter((file) => MIGRATION_FILE.test(file)).sort();
  }

  async status(): Promise<{ applied: string[]; pending: string[] }> {
    const [files, applied] = await Promise.all([this.files(), this.store.applied()]);
    return { applied, pending: files.filter((file) => !applied.includes(file)) };
  }

  /** Runs every pending migration in order; stops at the first failure. */
  async up(): Promise<string[]> {
    return this.withLock(async () => {
      const { pending } = await this.status();
      for (const file of pending) {
        this.context.log(`[up] ${file} ...`);
        await (await this.load(file)).up(this.context);
        await this.store.markApplied(file);
        this.context.log(`[up] ${file} done`);
      }
      return pending;
    });
  }

  /** Reverts the latest applied migration (optionally asserting its name). */
  async down(expected?: string): Promise<string | null> {
    return this.withLock(async () => {
      const latest = (await this.store.applied()).at(-1);
      if (!latest) return null;
      if (expected && expected !== latest) {
        throw new Error(`'${expected}' is not the latest applied migration ('${latest}')`);
      }
      this.context.log(`[down] ${latest} ...`);
      await (await this.load(latest)).down(this.context);
      await this.store.markReverted(latest);
      this.context.log(`[down] ${latest} done`);
      return latest;
    });
  }

  private async load(file: string): Promise<MigrationModule> {
    const migration = await this.loader(path.join(this.directory, file));
    if (typeof migration.up !== 'function' || typeof migration.down !== 'function') {
      throw new Error(`${file} must export async up() and down()`);
    }
    return migration;
  }

  private async withLock<T>(work: () => Promise<T>): Promise<T> {
    await this.store.lock();
    try {
      return await work();
    } finally {
      await this.store.unlock();
    }
  }
}
