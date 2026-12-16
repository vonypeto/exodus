import { Driver } from './types';

const examples: Record<Driver, { up: string; down: string }> = {
  mongo: {
    up: `  // const db = await context.mongo('AUTH_MONGODB_URI');\n  // await db.collection('credentials').createIndex({ email: 1 }, { unique: true });`,
    down: `  // const db = await context.mongo('AUTH_MONGODB_URI');\n  // await db.collection('credentials').dropIndex('email_1');`,
  },
  postgres: {
    up: `  // const sql = await context.postgres('AUTH_POSTGRES_URI');\n  // await sql.query('ALTER TABLE credentials ADD COLUMN locale text');`,
    down: `  // const sql = await context.postgres('AUTH_POSTGRES_URI');\n  // await sql.query('ALTER TABLE credentials DROP COLUMN locale');`,
  },
};

/** Body of a new migration file (`pnpm migrate:create -- <name> --driver <driver>`). */
export function migrationTemplate(driver: Driver, description: string): string {
  const example = examples[driver];
  return `import type { MigrationContext } from '../../src/libs/types';

export const description = ${JSON.stringify(description)};

/** Must be idempotent: safe to run again if a previous run crashed midway. */
export async function up(context: MigrationContext): Promise<void> {
${example.up}
}

export async function down(context: MigrationContext): Promise<void> {
${example.down}
}
`;
}
