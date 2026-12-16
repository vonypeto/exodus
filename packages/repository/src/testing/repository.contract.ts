import { ObjectId } from '@exodus/object-id';
import { DuplicateKeyError, Entity, Repository } from '../libs/types';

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

    test('findOne / findMany filter by equality, $in, $ne and ObjectId fields', async () => {
      const owner = ObjectId.generate();
      const a = item({ owner, name: 'a', score: 1 });
      const b = item({ owner, name: 'b', score: 2 });
      const c = item({ name: 'c', score: 3 });
      for (const entity of [a, b, c]) await fixture.repository.create(entity);

      expect((await fixture.repository.findOne({ name: 'b' }))?.id.equals(b.id)).toBe(true);
      expect(await fixture.repository.findMany({ owner })).toHaveLength(2);
      expect(await fixture.repository.findMany({ name: { $in: ['a', 'c'] } })).toHaveLength(2);
      expect(await fixture.repository.findMany({ name: { $ne: 'a' } })).toHaveLength(2);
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
      expect(await fixture.repository.count({ archivedAt: { $ne: null } })).toBe(1);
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
