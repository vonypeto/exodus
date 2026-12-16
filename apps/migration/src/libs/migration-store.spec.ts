import { PostgresMigrationStore } from './migration-store';

/** Records which `pg` connection (session) ran each statement. */
const mockSessions: { statements: string[] }[] = [];

jest.mock('pg', () => {
  class FakeSession {
    readonly statements: string[] = [];
    constructor() {
      mockSessions.push(this);
    }
    async connect() {
      return undefined;
    }
    async query(sql: string) {
      this.statements.push(sql);
      return { rows: [{ locked: true }] };
    }
    async end() {
      return undefined;
    }
    release() {
      return undefined;
    }
  }
  /** Worst case of a real pool: the idle connection was closed, so every query gets a new one. */
  class FakePool {
    async query(sql: string) {
      return new FakeSession().query(sql);
    }
    async connect() {
      return new FakeSession();
    }
    async end() {
      return undefined;
    }
  }
  return { Client: FakeSession, Pool: FakePool };
});

describe('PostgresMigrationStore', () => {
  test('takes and releases the advisory lock on one session', async () => {
    const store = await PostgresMigrationStore.connect('postgres://test');

    await store.lock();
    await store.markApplied('1-first.ts');
    await store.unlock();
    await store.close();

    // A session-level advisory lock belongs to one connection: unlocking on another one does nothing.
    const locking = mockSessions.filter((session) => session.statements.some((sql) => sql.includes('advisory')));
    expect(locking).toHaveLength(1);
    expect(locking[0]!.statements.filter((sql) => sql.includes('advisory'))).toEqual([
      'SELECT pg_try_advisory_lock($1) AS locked',
      'SELECT pg_advisory_unlock($1)',
    ]);
  });
});
