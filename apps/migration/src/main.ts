import { Command, Option } from 'commander';
import { promises as fs } from 'fs';
import path from 'path';
import { EnvMigrationContext } from './libs/context';
import { MongoMigrationStore, PostgresMigrationStore } from './libs/migration-store';
import { MigrationRunner, toMigrationFileName } from './libs/runner';
import { migrationTemplate } from './libs/template';
import { Driver, MigrationStore } from './libs/types';

const MIGRATIONS_ROOT = path.resolve(__dirname, '../migrations');

const driverOption = () =>
  new Option('-d, --driver <driver>', 'database driver')
    .choices(['mongo', 'postgres'])
    .default('mongo');

function trackingStore(driver: Driver): Promise<MigrationStore> {
  if (driver === 'postgres') {
    return PostgresMigrationStore.connect(requireEnv('MIGRATION_POSTGRES_URI'));
  }
  return MongoMigrationStore.connect(requireEnv('MIGRATION_MONGODB_URI'));
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`missing environment variable: ${key}`);
  return value;
}

async function withRunner<T>(driver: Driver, work: (runner: MigrationRunner) => Promise<T>) {
  const store = await trackingStore(driver);
  const context = new EnvMigrationContext();
  try {
    return await work(new MigrationRunner(path.join(MIGRATIONS_ROOT, driver), store, context));
  } finally {
    await Promise.allSettled([context.close(), store.close()]);
  }
}

const program = new Command('migration').description(
  'Timestamped database migrations for MongoDB and PostgreSQL (Opexa convention).'
);

program
  .command('create')
  .argument('<name>', 'what the migration does, e.g. "add locale to credentials"')
  .addOption(driverOption())
  .action(async (name: string, options: { driver: Driver }) => {
    const file = path.join(MIGRATIONS_ROOT, options.driver, toMigrationFileName(name));
    await fs.writeFile(file, migrationTemplate(options.driver, name), { flag: 'wx' });
    console.log(`created ${path.relative(process.cwd(), file)}`);
  });

program
  .command('up')
  .description('apply every pending migration in timestamp order')
  .addOption(driverOption())
  .action(async (options: { driver: Driver }) => {
    const applied = await withRunner(options.driver, (runner) => runner.up());
    console.log(applied.length ? `applied ${applied.length} migration(s)` : 'nothing to apply');
  });

program
  .command('down')
  .description('revert the latest applied migration')
  .argument('[name]', 'expected latest migration (safety check)')
  .addOption(driverOption())
  .action(async (name: string | undefined, options: { driver: Driver }) => {
    const reverted = await withRunner(options.driver, (runner) => runner.down(name));
    console.log(reverted ? `reverted ${reverted}` : 'nothing to revert');
  });

program
  .command('status')
  .addOption(driverOption())
  .action(async (options: { driver: Driver }) => {
    const { applied, pending } = await withRunner(options.driver, (runner) => runner.status());
    applied.forEach((file) => console.log(`  [x] ${file}`));
    pending.forEach((file) => console.log(`  [ ] ${file}`));
  });

program.parseAsync(process.argv).catch((error: Error) => {
  console.error(`migration failed: ${error.message}`);
  process.exit(1);
});
