import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AsyncEventDispatcherService } from '@exodus/async-event-module';
import { InternalApiKeyGuard, Public } from '@exodus/auth-guard';
import { AccountAsyncEventTargets, AccountAsyncEventType } from '@exodus/common';
import type { AccountCreatedAsyncEvent } from '@exodus/common';
import { ParseObjectIdPipe } from '@exodus/nestjs-infra';
import { ObjectId } from '@exodus/object-id';
import { AccountQueryService } from '../../../features/account/account-query.service';
import { AccountService } from '../../../features/account/account.service';
import type { Account } from '../../../features/account/repositories/account.repository';
import { CreateInternalAccountDto } from '../dto/account.dto';

/**
 * Service-to-service API (auth -> account). Protected by `x-internal-api-key`
 * instead of a user token; never route `/internal/*` through the public ingress.
 */
@Controller('internal/accounts')
@Public()
@UseGuards(InternalApiKeyGuard)
export class InternalAccountController {
  constructor(
    private readonly accounts: AccountService,
    private readonly queries: AccountQueryService,
    private readonly dispatcher: AsyncEventDispatcherService
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() input: CreateInternalAccountDto): Promise<Account> {
    const { account, created } = await this.accounts.createMemberAccount({
      id: ObjectId.from(input.id),
      email: input.email.toLowerCase(),
      username: input.username,
    });

    // Retries of an already-created account must not re-trigger side effects.
    if (created) {
      await this.dispatcher.dispatch<AccountCreatedAsyncEvent>(
        [...AccountAsyncEventTargets[AccountAsyncEventType.Created]],
        {
          id: ObjectId.generate(),
          type: AccountAsyncEventType.Created,
          payload: { account: account.id, email: account.email, username: account.username },
          timestamp: new Date(),
        },
        { category: 'LOW' }
      );
    }
    return account;
  }

  @Get(':id')
  async findById(@Param('id', ParseObjectIdPipe) id: ObjectId): Promise<Account> {
    const account = await this.queries.findById(id);
    if (!account) throw new NotFoundException('account not found');
    return account;
  }
}
