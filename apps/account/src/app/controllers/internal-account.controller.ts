import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { InternalApiKeyGuard, Public } from '@exodus/auth-guard';
import { ParseObjectIdPipe } from '@exodus/nestjs-infra';
import { ObjectId } from '@exodus/object-id';
import { AccountService } from '../../features/account/account.service';
import type { Account } from '../../features/account/account.types';
import { AccountExceptionFilter } from '../account-exception.filter';
import { CreateInternalAccountDto } from '../dto/account.dto';

/**
 * Service-to-service API (auth -> account). Protected by `x-internal-api-key`
 * instead of a user token; never route `/internal/*` through the public ingress.
 */
@Controller('internal/accounts')
@Public()
@UseGuards(InternalApiKeyGuard)
@UseFilters(AccountExceptionFilter)
export class InternalAccountController {
  constructor(private readonly accounts: AccountService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() input: CreateInternalAccountDto): Promise<Account> {
    return this.accounts.createMemberAccount({
      id: ObjectId.from(input.id),
      email: input.email.toLowerCase(),
      username: input.username,
    });
  }

  @Get(':id')
  async findById(@Param('id', ParseObjectIdPipe) id: ObjectId): Promise<Account> {
    const account = await this.accounts.findById(id);
    if (!account) throw new NotFoundException('account not found');
    return account;
  }
}
