import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AsyncEventDispatcherService } from '@exodus/async-event-module';
import { CurrentUser, Public, Roles } from '@exodus/auth-guard';
import type { AuthUser } from '@exodus/auth-guard';
import { AccountAsyncEventType, AccountRole, AsyncEventContexts } from '@exodus/common';
import type { AccountCreatedAsyncEvent } from '@exodus/common';
import { ParseObjectIdPipe } from '@exodus/nestjs-infra';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';
import type { Connection } from '@exodus/repository';
import { AccountService } from '../../../features/account/account.service';
import type { Account } from '../../../features/account/repositories/account.repository';
import {
  ChangeStatusDto,
  CreateMemberDto,
  ListAccountsQueryDto,
  RegisterMemberDto,
  UpdateProfileDto,
} from '../dto/account.dto';
import { DataloaderService } from '../dataloader.service';
import type { DataloaderContext } from '../dataloader.service';

/** Every route needs an access token except `register`. */
@Controller('accounts')
export class AccountController {
  private readonly logger = new Logger(AccountController.name);

  constructor(
    private readonly accounts: AccountService,
    private readonly dataloaders: DataloaderService,
    private readonly dispatcher: AsyncEventDispatcherService
  ) {}

  /** Sign-in (`POST /auth/login`) works once auth's projection has the account. */
  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() { email, username, password }: RegisterMemberDto): Promise<Account> {
    return this.created(await this.accounts.registerMember({ email, username, password }));
  }

  @Post()
  @Roles(AccountRole.Admin)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() input: CreateMemberDto): Promise<Account> {
    return this.created(await this.accounts.registerMember(input));
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser, @Req() request: DataloaderContext): Promise<Account> {
    return this.getOrThrow(request, user.id);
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
    return this.accounts.list(query);
  }

  @Get(':id')
  @Roles(AccountRole.Admin)
  async findById(
    @Param('id', ParseObjectIdPipe) id: ObjectId,
    @Req() request: DataloaderContext
  ): Promise<Account> {
    return this.getOrThrow(request, id);
  }

  /** No async event: auth's projection reacts to `MemberAccountStatusChanged`. */
  @Patch(':id/status')
  @Roles(AccountRole.Admin)
  async changeStatus(
    @Param('id', ParseObjectIdPipe) id: ObjectId,
    @Body() input: ChangeStatusDto
  ): Promise<Account> {
    return this.accounts.changeStatus(id, input.status, input.reason);
  }

  /** The account already exists, so a failed side-effect dispatch is logged, not returned. */
  private async created(account: Account): Promise<Account> {
    await this.dispatcher
      .dispatch<AccountCreatedAsyncEvent>(
        [AsyncEventContexts.Account],
        {
          id: ObjectId.generate(ObjectType.Event),
          type: AccountAsyncEventType.Created,
          payload: { account: account.id, email: account.email, username: account.username },
          timestamp: new Date(),
        },
        { category: 'LOW' }
      )
      .catch((error: unknown) =>
        this.logger.warn(
          `AccountCreated not dispatched (welcome flow skipped): account=${account.id.toString()} error=${String(error)}`
        )
      );
    return account;
  }

  private async getOrThrow(request: DataloaderContext, id: ObjectId): Promise<Account> {
    const account = await this.dataloaders.dataloader(request, 'Account').load(id);
    if (!account) throw new NotFoundException('account not found');
    return account;
  }
}
