import { Body, Controller, Get, NotFoundException, Param, Patch, Query } from '@nestjs/common';
import { AsyncEventDispatcherService } from '@exodus/async-event-module';
import { CurrentUser, Roles } from '@exodus/auth-guard';
import type { AuthUser } from '@exodus/auth-guard';
import { AccountAsyncEventTargets, AccountAsyncEventType, AccountRole } from '@exodus/common';
import type { AccountStatusChangedAsyncEvent } from '@exodus/common';
import { ParseObjectIdPipe } from '@exodus/nestjs-infra';
import { ObjectId } from '@exodus/object-id';
import type { Connection } from '@exodus/repository';
import { AccountQueryService } from '../../../features/account/account-query.service';
import { AccountService } from '../../../features/account/account.service';
import type { Account } from '../../../features/account/repositories/account.repository';
import { ChangeStatusDto, ListAccountsQueryDto, UpdateProfileDto } from '../dto/account.dto';

/**
 * Public account API. Every route requires a valid access token (global guard).
 * Commands go to `AccountService`, reads to `AccountQueryService` (CQRS);
 * domain errors are mapped to HTTP by the global `AllExceptionsFilter`.
 */
@Controller('accounts')
export class AccountController {
  constructor(
    private readonly accounts: AccountService,
    private readonly queries: AccountQueryService,
    private readonly dispatcher: AsyncEventDispatcherService
  ) {}

  @Get('me')
  async me(@CurrentUser() user: AuthUser): Promise<Account> {
    return this.getOrThrow(user.id);
  }

  @Patch('me')
  async updateMyProfile(
    @CurrentUser() user: AuthUser,
    @Body() input: UpdateProfileDto
  ): Promise<Account> {
    return this.accounts.updateProfile(user.id, input);
  }

  /** `GET /accounts?first=20&after=<cursor>&status=ACTIVE&email=ada` (newest first). */
  @Get()
  @Roles(AccountRole.Admin)
  async list(@Query() query: ListAccountsQueryDto): Promise<Connection<Account>> {
    return this.queries.list(query);
  }

  @Get(':id')
  @Roles(AccountRole.Admin)
  async findById(@Param('id', ParseObjectIdPipe) id: ObjectId): Promise<Account> {
    return this.getOrThrow(id);
  }

  @Patch(':id/status')
  @Roles(AccountRole.Admin)
  async changeStatus(
    @Param('id', ParseObjectIdPipe) id: ObjectId,
    @Body() input: ChangeStatusDto
  ): Promise<Account> {
    const { account } = await this.accounts.changeStatus(id, input.status, input.reason);

    // Auth disables sign-in and revokes sessions (or re-enables). Sent even when the
    // status did not change: auth's handling is idempotent, and repeating the request
    // re-sends an event whose earlier dispatch failed.
    await this.dispatcher.dispatch<AccountStatusChangedAsyncEvent>(
      [...AccountAsyncEventTargets[AccountAsyncEventType.StatusChanged]],
      {
        id: ObjectId.generate(),
        type: AccountAsyncEventType.StatusChanged,
        payload: { account: id, status: account.status, reason: input.reason },
        timestamp: new Date(),
      },
      { category: 'HIGH' }
    );
    return account;
  }

  private async getOrThrow(id: ObjectId): Promise<Account> {
    const account = await this.queries.findById(id);
    if (!account) throw new NotFoundException('account not found');
    return account;
  }
}
