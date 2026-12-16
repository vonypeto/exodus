import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
  UseFilters,
} from '@nestjs/common';
import { CurrentUser, Roles } from '@exodus/auth-guard';
import type { AuthUser } from '@exodus/auth-guard';
import { AccountRole } from '@exodus/common';
import { ParseObjectIdPipe } from '@exodus/nestjs-infra';
import { ObjectId } from '@exodus/object-id';
import { AccountService } from '../../features/account/account.service';
import type { Account } from '../../features/account/account.types';
import { AccountExceptionFilter } from '../account-exception.filter';
import { ChangeStatusDto, ListAccountsQueryDto, UpdateProfileDto } from '../dto/account.dto';

/** Public account API. Every route requires a valid access token (global guard). */
@Controller('accounts')
@UseFilters(AccountExceptionFilter)
export class AccountController {
  constructor(private readonly accounts: AccountService) {}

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

  @Get()
  @Roles(AccountRole.Admin)
  async list(@Query() query: ListAccountsQueryDto) {
    return this.accounts.list(query);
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
    return this.accounts.changeStatus(id, input.status, input.reason);
  }

  private async getOrThrow(id: ObjectId): Promise<Account> {
    const account = await this.accounts.findById(id);
    if (!account) throw new NotFoundException('account not found');
    return account;
  }
}
