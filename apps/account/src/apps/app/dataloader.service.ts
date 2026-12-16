import { Injectable } from '@nestjs/common';
import Dataloader from 'dataloader';
import { ObjectId } from '@exodus/object-id';
import { MAX_IN_VALUES } from '@exodus/repository';
import { ObjectType } from '@exodus/shared';
import { AccountService } from '../../features/account/account.service';
import type { Account } from '../../features/account/repositories/account.repository';

type Loaders = {
  Account: Dataloader<ObjectId, Account | undefined, string>;
};

/** Where loaders live for one request (the Express request object). */
export type DataloaderContext = { dataloaders?: Partial<Loaders> };

/** Results in key order; `undefined` where nothing was found. */
function normalizeDataloaderResults<T extends { id: ObjectId }>(keys: readonly ObjectId[], results: T[]) {
  const byId = new Map(results.map((item) => [item.id.toString(), item]));
  return keys.map((key) => byId.get(key.toString()));
}

/**
 * Per-request DataLoaders: every `load(id)` of one type in the same tick becomes a
 * single `id IN (…)` query (MongoDB or PostgreSQL, through the repository), and
 * results are cached for the rest of the request. Ids carry their `ObjectType`, so
 * an id of another type never reaches the database.
 */
@Injectable()
export class DataloaderService {
  constructor(private readonly accounts: AccountService) {}

  dataloader<T extends keyof Loaders>(ctx: DataloaderContext, type: T): Loaders[T] {
    ctx.dataloaders ??= {};
    ctx.dataloaders[type] ??= this.create(type);
    return ctx.dataloaders[type] as Loaders[T];
  }

  private create(type: keyof Loaders): Loaders[keyof Loaders] {
    switch (type) {
      case 'Account':
        return new Dataloader<ObjectId, Account | undefined, string>(
          async (keys) => {
            const ids = keys.filter((key) => key.type === ObjectType.Account);
            const accounts = ids.length > 0 ? await this.accounts.findByIds(ids) : [];
            return normalizeDataloaderResults(keys, accounts);
          },
          { cacheKeyFn: (key) => key.toString(), maxBatchSize: MAX_IN_VALUES }
        );
    }
  }
}
