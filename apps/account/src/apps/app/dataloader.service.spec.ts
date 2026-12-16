import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import type { AccountService } from '../../features/account/account.service';
import { DataloaderService } from './dataloader.service';

function setup() {
  const findByIds = jest.fn(async (ids: readonly ObjectId[]) =>
    ids.map((id) => ({ id, email: `${id.toString()}@example.com` }))
  );
  const service = new DataloaderService({ findByIds } as unknown as AccountService);
  return { service, findByIds };
}

describe('DataloaderService', () => {
  test('loads in the same tick become one query, results in key order', async () => {
    const { service, findByIds } = setup();
    const ctx = {};
    const [a, b] = [ObjectId.generate(ObjectType.Account), ObjectId.generate(ObjectType.Account)];

    const loaded = await Promise.all([
      service.dataloader(ctx, 'Account').load(b),
      service.dataloader(ctx, 'Account').load(a),
    ]);

    expect(findByIds).toHaveBeenCalledTimes(1);
    expect(loaded.map((account) => account?.id.toString())).toEqual([b.toString(), a.toString()]);
  });

  test('caches per request, not across requests', async () => {
    const { service, findByIds } = setup();
    const id = ObjectId.generate(ObjectType.Account);
    const request = {};

    await service.dataloader(request, 'Account').load(id);
    await service.dataloader(request, 'Account').load(id);
    await service.dataloader({}, 'Account').load(id);

    expect(findByIds).toHaveBeenCalledTimes(2);
  });

  test('an id of another type resolves to undefined without a query', async () => {
    const { service, findByIds } = setup();

    const loaded = await service.dataloader({}, 'Account').load(ObjectId.generate(ObjectType.Session));

    expect(loaded).toBeUndefined();
    expect(findByIds).not.toHaveBeenCalled();
  });
});
