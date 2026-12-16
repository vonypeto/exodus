import { ObjectId } from '@exodus/object-id';
import { DuplicateKeyError, Entity, InvalidCursorError, Repository } from '../libs/types';

/** Entity used by the shared contract tests. */
export type ContractItem = Entity & {
  owner: ObjectId;
  name: string;
  score: number;
  createdAt: Date;
  archivedAt?: Date;
};

export type ContractFixture = {
  repository: Repository<ContractItem>;
  /** Removes all rows between tests. */
  reset: () => Promise<void>;
  teardown: () => Promise<void>;
};

const SETUP_TIMEOUT_MS = 120_000;

function item(overrides: Partial<ContractItem> = {}): ContractItem {
  return {
    id: ObjectId.generate(),
    owner: ObjectId.generate(),
    name: `item-${Math.random().toString(36).slice(2, 10)}`,
    score: 1,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

/**
 * One behavioural contract for every `Repository` implementation (LSP):
 * in-memory, MongoDB and PostgreSQL must all pass the same tests.
 *
 * The implementation must enforce a unique key on `name`.
 */
export function describeRepositoryContract(
  label: string,
  setup: () => Promise<ContractFixture>,
  describeFn: jest.Describe = describe
) {
  describeFn(`Repository contract: ${label}`, () => {
    let fixture: ContractFixture;

    // Generous: the first MongoDB run downloads the mongod binary.
    beforeAll(async () => {
      fixture = await setup();
    }, SETUP_TIMEOUT_MS);
    afterEach(() => fixture.reset());
    afterAll(() => fixture.teardown());

    test('create + findById round-trips ObjectId and Date fields', async () => {
      const created = item();
      await fixture.repository.create(created);

      const found = await fixture.repository.findById(created.id);

      expect(found?.id.equals(created.id)).toBe(true);
      expect(found?.owner.equals(created.owner)).toBe(true);
      expect(found?.createdAt.toISOString()).toBe(created.createdAt.toISOString());
      expect(found?.name).toBe(created.name);
    });

    test('findById returns null when missing', async () => {
      expect(await fixture.repository.findById(ObjectId.generate())).toBeNull();
    });

    test('unique keys raise DuplicateKeyError', async () => {
      await fixture.repository.create(item({ name: 'taken' }));
      await expect(fixture.repository.create(item({ name: 'taken' }))).rejects.toBeInstanceOf(
        DuplicateKeyError
      );
    });

    test('findOne / findMany filter by equality, in, notEqual and ObjectId fields', async () => {
      const owner = ObjectId.generate();
      const a = item({ owner, name: 'a', score: 1 });
      const b = item({ owner, name: 'b', score: 2 });
      const c = item({ name: 'c', score: 3 });
      for (const entity of [a, b, c]) await fixture.repository.create(entity);

      expect((await fixture.repository.findOne({ name: 'b' }))?.id.equals(b.id)).toBe(true);
      expect(await fixture.repository.findMany({ owner })).toHaveLength(2);
      expect(await fixture.repository.findMany({ owner: { equal: owner } })).toHaveLength(2);
      expect(await fixture.repository.findMany({ name: { in: ['a', 'c'] } })).toHaveLength(2);
      expect(await fixture.repository.findMany({ name: { notIn: ['a', 'c'] } })).toHaveLength(1);
      expect(await fixture.repository.findMany({ name: { notEqual: 'a' } })).toHaveLength(2);
      expect(await fixture.repository.findMany({ name: { in: [] } })).toHaveLength(0);
    });

    test('range operators combine on one field and work on numbers and dates', async () => {
      for (const score of [1, 2, 3, 4]) {
        await fixture.repository.create(
          item({ name: `r${score}`, score, createdAt: new Date(Date.UTC(2026, 0, score)) })
        );
      }

      const scores = async (filter: Parameters<typeof fixture.repository.findMany>[0]) =>
        (await fixture.repository.findMany(filter, { sort: { score: 'asc' } })).map((e) => e.score);

      expect(await scores({ score: { greaterThan: 1, lesserThanOrEqual: 3 } })).toEqual([2, 3]);
      expect(await scores({ score: { greaterThanOrEqual: 3 } })).toEqual([3, 4]);
      expect(await scores({ createdAt: { lesserThan: new Date(Date.UTC(2026, 0, 3)) } })).toEqual([1, 2]);
    });

    test('contains is a case-insensitive literal substring (no pattern injection)', async () => {
      await fixture.repository.create(item({ name: 'Alpha_one' }));
      await fixture.repository.create(item({ name: 'beta.two' }));
      await fixture.repository.create(item({ name: 'gammaXone' }));

      expect(await fixture.repository.count({ name: { contains: 'ALPHA' } })).toBe(1);
      expect(await fixture.repository.count({ name: { contains: '_one' } })).toBe(1);
      expect(await fixture.repository.count({ name: { contains: '.' } })).toBe(1);
    });

    test('notEqual and notIn also match missing fields', async () => {
      await fixture.repository.create(item({ name: 'archived', archivedAt: new Date('2026-02-01') }));
      await fixture.repository.create(item({ name: 'active' }));

      const other = new Date('2026-03-01');
      expect(await fixture.repository.count({ archivedAt: { notEqual: other } })).toBe(2);
      expect(await fixture.repository.count({ archivedAt: { notIn: [other] } })).toBe(2);
      expect(await fixture.repository.count({ archivedAt: { equal: null } })).toBe(1);
    });

    test('or / and groups nest and combine with field conditions', async () => {
      for (const [name, score] of [['n1', 1], ['n2', 2], ['n3', 3], ['n4', 4]] as const) {
        await fixture.repository.create(item({ name, score }));
      }
      const names = async (filter: Parameters<typeof fixture.repository.findMany>[0]) =>
        (await fixture.repository.findMany(filter, { sort: { score: 'asc' } })).map((e) => e.name);

      expect(await names({ or: [{ name: 'n1' }, { score: { greaterThanOrEqual: 4 } }] })).toEqual(['n1', 'n4']);
      expect(
        await names({
          score: { greaterThan: 1 },
          or: [{ name: 'n2' }, { and: [{ score: { lesserThan: 4 } }, { name: { notEqual: 'n2' } }] }],
        })
      ).toEqual(['n2', 'n3']);
      expect(await names({ or: [] })).toEqual([]);
      expect(await names({ and: [] })).toHaveLength(4);
    });

    test('startsWith is a case-sensitive literal prefix', async () => {
      await fixture.repository.create(item({ name: 'ada_lovelace' }));
      await fixture.repository.create(item({ name: 'Ada_byron' }));
      await fixture.repository.create(item({ name: 'adaXlovelace' }));

      expect(await fixture.repository.count({ name: { startsWith: 'ada' } })).toBe(2);
      expect(await fixture.repository.count({ name: { startsWith: 'ada_' } })).toBe(1);
    });

    test('createMany inserts in bulk and reports duplicates after writing the rest', async () => {
      const batch = [item({ name: 'b1' }), item({ name: 'b2' }), item({ name: 'b3' })];
      await fixture.repository.createMany(batch);
      expect(await fixture.repository.count()).toBe(3);

      await expect(
        fixture.repository.createMany([item({ name: 'b4' }), item({ name: 'b1' }), item({ name: 'b5' })])
      ).rejects.toBeInstanceOf(DuplicateKeyError);
      expect(await fixture.repository.count({ name: { in: ['b4', 'b5'] } })).toBe(2);
      await fixture.repository.createMany([]);
    });

    test('count can be capped', async () => {
      await fixture.repository.createMany([1, 2, 3, 4, 5].map((n) => item({ name: `c${n}` })));
      expect(await fixture.repository.count({}, { limit: 3 })).toBe(3);
      expect(await fixture.repository.count({}, { limit: 10 })).toBe(5);
    });

    test('guards against pathological filters', async () => {
      const tooMany = Array.from({ length: 1_001 }, (_, n) => `v${n}`);
      await expect(fixture.repository.findMany({ name: { in: tooMany } })).rejects.toThrow('at most');

      let deep: Record<string, unknown> = { name: 'x' };
      for (let level = 0; level < 10; level++) deep = { or: [deep] };
      await expect(fixture.repository.findMany(deep as never)).rejects.toThrow('nesting');
    });

    test('rejects values whose meaning would differ between databases', async () => {
      const findMany = (filter: unknown) => fixture.repository.findMany(filter as never);
      await expect(findMany({ name: { in: [null] } })).rejects.toThrow('null');
      await expect(findMany({ name: { notIn: ['x', null] } })).rejects.toThrow('null');
      await expect(findMany({ name: { in: 'x' } })).rejects.toThrow('array');
      await expect(findMany({ score: { greaterThan: null } })).rejects.toThrow('null');
    });

    test('text compares and sorts in byte order (uppercase before lowercase)', async () => {
      for (const name of ['b', 'B', 'a', 'c']) await fixture.repository.create(item({ name }));

      const sorted = await fixture.repository.findMany({}, { sort: { name: 'asc' } });
      expect(sorted.map((e) => e.name)).toEqual(['B', 'a', 'b', 'c']);

      const greater = await fixture.repository.findMany(
        { name: { greaterThan: 'a' } },
        { sort: { name: 'asc' } }
      );
      expect(greater.map((e) => e.name)).toEqual(['b', 'c']);
    });

    test('limit 0 or below returns nothing and a count capped at 0 is 0', async () => {
      await fixture.repository.create(item());
      await fixture.repository.create(item());
      expect(await fixture.repository.findMany({}, { limit: 0 })).toEqual([]);
      expect(await fixture.repository.findMany({}, { limit: -1 })).toEqual([]);
      expect(await fixture.repository.count({}, { limit: 0 })).toBe(0);
      expect(await fixture.repository.count({}, { limit: -1 })).toBe(0);
    });

    test('missing values sort first ascending and last descending', async () => {
      await fixture.repository.create(item({ name: 'late', archivedAt: new Date('2026-03-01') }));
      await fixture.repository.create(item({ name: 'none' }));
      await fixture.repository.create(item({ name: 'early', archivedAt: new Date('2026-01-01') }));

      const asc = await fixture.repository.findMany({}, { sort: { archivedAt: 'asc' } });
      const desc = await fixture.repository.findMany({}, { sort: { archivedAt: 'desc' } });
      expect(asc.map((e) => e.name)).toEqual(['none', 'early', 'late']);
      expect(desc.map((e) => e.name)).toEqual(['late', 'early', 'none']);
    });

    test('unknown filter operators are rejected', async () => {
      await expect(
        fixture.repository.findMany({ name: { like: 'x' } } as never)
      ).rejects.toThrow('unsupported filter operator');
    });

    test('connection pages newest-first with stable cursors and no duplicates', async () => {
      const created: ContractItem[] = [];
      for (let index = 0; index < 5; index++) {
        const entity = item({ name: `p${index}`, score: index % 2 });
        await fixture.repository.create(entity);
        created.push(entity);
        await new Promise((resolve) => setTimeout(resolve, 2)); // distinct ms timestamps
      }

      const seen: string[] = [];
      let after: string | undefined;
      let pages = 0;
      for (;;) {
        const page = await fixture.repository.connection({}, { first: 2, after });
        seen.push(...page.edges.map((edge) => edge.node.name));
        pages++;
        if (!page.pageInfo.hasNextPage) break;
        after = page.pageInfo.endCursor ?? undefined;
      }

      expect(pages).toBe(3);
      expect(seen).toEqual(['p4', 'p3', 'p2', 'p1', 'p0']);

      const filtered = await fixture.repository.connection({ score: 1 }, { order: 'asc' });
      expect(filtered.edges.map((edge) => edge.node.name)).toEqual(['p1', 'p3']);
      expect(filtered.pageInfo).toEqual({ hasNextPage: false, endCursor: filtered.edges[1]?.cursor });

      await expect(fixture.repository.connection({}, { after: 'not-a-cursor' })).rejects.toBeInstanceOf(
        InvalidCursorError
      );
    });

    test('findMany sorts, skips and limits', async () => {
      for (const score of [3, 1, 2]) {
        await fixture.repository.create(item({ name: `s${score}`, score }));
      }

      const page = await fixture.repository.findMany(
        {},
        { sort: { score: 'desc' }, skip: 1, limit: 1 }
      );

      expect(page.map((entity) => entity.score)).toEqual([2]);
    });

    test('null filters match missing fields (compare-and-set)', async () => {
      const target = item();
      await fixture.repository.create(target);

      const first = await fixture.repository.updateMany(
        { id: target.id, archivedAt: null },
        { archivedAt: new Date() }
      );
      const second = await fixture.repository.updateMany(
        { id: target.id, archivedAt: null },
        { archivedAt: new Date() }
      );

      expect([first, second]).toEqual([1, 0]);
      expect(await fixture.repository.count({ archivedAt: { notEqual: null } })).toBe(1);
    });

    test('updateById returns the updated entity; deleteById removes it', async () => {
      const target = item({ score: 1 });
      await fixture.repository.create(target);

      const updated = await fixture.repository.updateById(target.id, { score: 5 });
      expect(updated?.score).toBe(5);
      expect(await fixture.repository.updateById(ObjectId.generate(), { score: 9 })).toBeNull();

      expect(await fixture.repository.deleteById(target.id)).toBe(true);
      expect(await fixture.repository.exists({ id: target.id })).toBe(false);
    });

    test('count and exists', async () => {
      await fixture.repository.create(item({ name: 'x', score: 7 }));
      expect(await fixture.repository.count({ score: 7 })).toBe(1);
      expect(await fixture.repository.exists({ name: 'x' })).toBe(true);
      expect(await fixture.repository.exists({ name: 'missing' })).toBe(false);
    });
  });
}
