import '../setup';
import { AccountRole, IdentityTakenError } from '@exodus/common';
import { ConfigService } from '@exodus/config';
import { AdminBootstrapService } from '../../src/apps/app/admin-bootstrap.service';
import { AccountService } from '../../src/features/account/account.service';
import { setupFixture } from './fixture';

const ADMIN = {
  BOOTSTRAP_ADMIN_EMAIL: 'admin@exodus.test',
  BOOTSTRAP_ADMIN_USERNAME: 'backoffice_admin',
  BOOTSTRAP_ADMIN_PASSWORD: 'bootstrap-admin-password',
};

describe('predefined backoffice admin', () => {
  test.concurrent('is created with the ADMIN role, once', async () => {
    const { module, teardown } = await setupFixture();
    try {
      const accounts = module.get(AccountService);
      const register = jest.spyOn(accounts, 'registerMember');
      const bootstrap = new AdminBootstrapService(new ConfigService({ data: ADMIN }), accounts);

      await bootstrap.onApplicationBootstrap();
      await bootstrap.onApplicationBootstrap();

      await expect(register.mock.results[0]!.value).resolves.toMatchObject({
        username: ADMIN.BOOTSTRAP_ADMIN_USERNAME,
        roles: [AccountRole.Admin],
      });
      await expect(register.mock.results[1]!.value).rejects.toBeInstanceOf(IdentityTakenError);
    } finally {
      await teardown();
    }
  });

  test.concurrent('does nothing without a password', async () => {
    const { module, teardown } = await setupFixture();
    try {
      const accounts = module.get(AccountService);
      const register = jest.spyOn(accounts, 'registerMember');
      const { BOOTSTRAP_ADMIN_PASSWORD: _password, ...withoutPassword } = ADMIN;

      await new AdminBootstrapService(new ConfigService({ data: withoutPassword }), accounts).onApplicationBootstrap();

      expect(register).not.toHaveBeenCalled();
    } finally {
      await teardown();
    }
  });

  test('a password shorter than 12 characters stops startup', async () => {
    const registerMember = jest.fn();
    const bootstrap = new AdminBootstrapService(
      new ConfigService({ data: { ...ADMIN, BOOTSTRAP_ADMIN_PASSWORD: 'short-pass1' } }),
      { registerMember } as unknown as AccountService
    );

    await expect(bootstrap.onApplicationBootstrap()).rejects.toThrow(
      'BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters'
    );
    expect(registerMember).not.toHaveBeenCalled();
  });
});
