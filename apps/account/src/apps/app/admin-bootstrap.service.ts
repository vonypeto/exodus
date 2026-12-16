import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { AccountRole, IdentityTakenError } from '@exodus/common';
import { ConfigService } from '@exodus/config';
import { AccountService } from '../../features/account/account.service';
import { AccountConfigKeys } from '../../libs/config';
import { PASSWORD_MIN_LENGTH } from './dto/account.dto';

/**
 * Creates the predefined backoffice admin on startup when `BOOTSTRAP_ADMIN_*` is set, through the
 * normal registration (so auth's projection gives it sign-in). Already there: nothing happens.
 */
@Injectable()
export class AdminBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly accounts: AccountService
  ) {}

  async onApplicationBootstrap() {
    const email = this.config.getString(AccountConfigKeys.BootstrapAdminEmail, { optional: true });
    const username = this.config.getString(AccountConfigKeys.BootstrapAdminUsername, { optional: true });
    const password = this.config.getString(AccountConfigKeys.BootstrapAdminPassword, { optional: true });
    if (!email || !username || !password) return;
    // Registration through the API enforces this in the DTO; the bootstrap path bypasses it.
    if (password.length < PASSWORD_MIN_LENGTH) {
      throw new Error(
        `${AccountConfigKeys.BootstrapAdminPassword} must be at least ${PASSWORD_MIN_LENGTH} characters`
      );
    }

    try {
      const admin = await this.accounts.registerMember({ email, username, password, roles: [AccountRole.Admin] });
      this.logger.log(`backoffice admin created: account=${admin.id.toString()} username=${username}`);
    } catch (error) {
      if (!(error instanceof IdentityTakenError)) throw error;
      this.logger.log(`backoffice admin not created: email or username already taken (username=${username})`);
    }
  }
}
