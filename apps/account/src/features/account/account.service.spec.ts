import { Logger } from '@nestjs/common';
import { IdentityTakenError } from '@exodus/common';
import { PasswordHasher } from '@exodus/password-hasher';
import { InMemoryRepository } from '@exodus/repository';
import { ObjectType } from '@exodus/shared';
import { AccountService } from './account.service';
import type { Reservation } from '../reservation/repositories/reservation.repository';
import type { Account } from './repositories/account.repository';

type Failure = 'before-save' | 'after-save' | 'store-down';

/**
 * Just enough of an Arque aggregate factory. `fail`: 'before-save' throws before the event is
 * stored; 'after-save' stores it and then throws (as when Kafka rejects the publish);
 * 'store-down' throws before saving and every later load fails too.
 */
function fakeAggregates(fail?: Failure) {
  const saved = new Set<string>();
  let loads = 0;
  return {
    load: async (id: Buffer) => {
      if (fail === 'store-down' && loads++ > 0) throw new Error('event store still unavailable');
      return {
        version: saved.has(id.toString('hex')) ? 1 : 0,
        state: {} as Record<string, unknown>,
        async process(command: { args: [Record<string, unknown>] }, aggregateId: Buffer) {
          if (fail === 'before-save' || fail === 'store-down') throw new Error('event store unavailable');
          saved.add(aggregateId.toString('hex'));
          if (fail === 'after-save') throw new Error('kafka unavailable');
          const { passwordHash, ...rest } = command.args[0];
          void passwordHash;
          this.state = { ...rest, status: 'ACTIVE' };
        },
      };
    },
  };
}

function setup(opts: { fail?: Failure } = {}) {
  const reservations = new InMemoryRepository<Reservation>(['key']);
  const service = new AccountService(
    fakeAggregates(opts.fail) as never,
    new InMemoryRepository<Account>(['email', 'username']),
    reservations,
    new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 })
  );
  return { service, reservations };
}

const input = { email: 'Ada@Example.com', username: 'Ada', password: 'correct horse battery' };

describe('AccountService.registerMember', () => {
  test('reserves the email and username, and returns an Account-typed id without the hash', async () => {
    const { service, reservations } = setup();

    const account = await service.registerMember(input);

    expect(account.id.type).toBe(ObjectType.Account);
    expect(account).toMatchObject({ email: 'ada@example.com', username: 'ada' });
    expect(account).not.toHaveProperty('passwordHash');
    expect((await reservations.findMany()).map((r) => r.key).sort()).toEqual(['email:ada@example.com', 'username:ada']);
  });

  test('a taken username is 409 and does not leave the new email reserved', async () => {
    const { service, reservations } = setup();
    await service.registerMember(input);

    await expect(service.registerMember({ ...input, email: 'other@example.com' })).rejects.toBeInstanceOf(
      IdentityTakenError
    );

    expect(await reservations.exists({ key: 'email:other@example.com' })).toBe(false);
  });

  test('a command that stored nothing releases both reservations, so the user can retry', async () => {
    const { service, reservations } = setup({ fail: 'before-save' });

    await expect(service.registerMember(input)).rejects.toThrow('event store unavailable');

    expect(await reservations.count()).toBe(0);
  });

  test('an event stored but not published keeps the reservations (the account exists)', async () => {
    const { service, reservations } = setup({ fail: 'after-save' });

    await expect(service.registerMember(input)).rejects.toThrow('kafka unavailable');

    expect(await reservations.count()).toBe(2);
  });

  test('if the event store cannot say whether the account was saved, the original error is thrown', async () => {
    const { service, reservations } = setup({ fail: 'store-down' });
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    try {
      await expect(service.registerMember(input)).rejects.toThrow('event store unavailable');

      // Kept: releasing could let a second account take the email of one that was saved.
      expect(await reservations.count()).toBe(2);
      expect(logged).toHaveBeenCalledWith(expect.stringContaining('reservations kept'));
    } finally {
      logged.mockRestore();
    }
  });
});

