import { existsSync } from 'fs';
import path from 'path';
import { migrationTemplate } from './template';
import type { Driver } from './types';

const MIGRATIONS_ROOT = path.join(__dirname, '../../migrations');
const DRIVERS: Driver[] = ['mongo', 'postgres'];

describe('migrationTemplate', () => {
  test.each(DRIVERS)('imports the types from where a new %s migration is written', (driver) => {
    const [, importPath] = /from '([^']+)'/.exec(migrationTemplate(driver, 'add x')) ?? [];

    expect(existsSync(`${path.resolve(MIGRATIONS_ROOT, driver, importPath ?? '')}.ts`)).toBe(true);
  });
});
