import {
  Body,
  Controller,
  Delete,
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
import {
  AccountAsyncEventType,
  AccountRole,
  AccountStatus,
  AsyncEventContexts,
  AuditAsyncEventType,
} from '@exodus/common';
import type { AccountCreatedAsyncEvent, AuditAction, AuditLoggedAsyncEvent } from '@exodus/common';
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

/** Every route needs an access token except `register`. Every change is audited (report service). */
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
    return this.created(null, await this.accounts.registerMember({ email, username, password }));
  }

  @Post()
  @Roles(AccountRole.Admin)
  @HttpCode(HttpStatus.CREATED)
  async create(@CurrentUser() user: AuthUser, @Body() input: CreateMemberDto): Promise<Account> {
    return this.created(user.id, await this.accounts.registerMember(input));
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser, @Req() request: DataloaderContext): Promise<Account> {
    return this.getOrThrow(request, user.id);
  }

  @Patch('me')
  async updateMyProfile(@CurrentUser() user: AuthUser, @Body() input: UpdateProfileDto): Promise<Account> {
    const account = await this.accounts.updateProfile(user.id, input);
    await this.audit(user.id, 'account.updated', account.id, defined(input));
    return account;
  }

  /** `GET /accounts?first=20&after=<cursor>&status=ACTIVE&email=ada` (newest first). */
  @Get()
  @Roles(AccountRole.Admin)
  async list(@Query() query: ListAccountsQueryDto): Promise<Connection<Account>> {
    return this.accounts.list(query);
  }

  @Get(':id')
  @Roles(AccountRole.Admin)
  async findById(@Param('id', ParseObjectIdPipe) id: ObjectId, @Req() request: DataloaderContext): Promise<Account> {
    return this.getOrThrow(request, id);
  }

  @Patch(':id')
  @Roles(AccountRole.Admin)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: ObjectId,
    @Body() input: UpdateProfileDto
  ): Promise<Account> {
    const account = await this.accounts.updateProfile(id, input);
    await this.audit(user.id, 'account.updated', id, defined(input));
    return account;
  }

  /** Auth's projection blocks sign-in for blocked statuses (`MemberAccountStatusChanged`). */
  @Patch(':id/status')
  @Roles(AccountRole.Admin)
  async changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: ObjectId,
    @Body() input: ChangeStatusDto
  ): Promise<Account> {
    const { account, changed } = await this.accounts.changeStatus(id, input.status, input.reason);
    if (changed) await this.audit(user.id, 'account.status-changed', id, defined({ status: input.status, reason: input.reason }));
    return account;
  }

  /** Soft delete: status DELETED (events are immutable; sign-in is blocked). */
  @Delete(':id')
  @Roles(AccountRole.Admin)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: ObjectId): Promise<Account> {
    const { account, changed } = await this.accounts.changeStatus(id, AccountStatus.DELETED);
    if (changed) await this.audit(user.id, 'account.deleted', id, {});
    return account;
  }

  private async created(actor: ObjectId | null, account: Account): Promise<Account> {
    await this.dispatchSideEffect<AccountCreatedAsyncEvent>([AsyncEventContexts.Account], {
      id: ObjectId.generate(ObjectType.Event),
      type: AccountAsyncEventType.Created,
      payload: { account: account.id, email: account.email, username: account.username },
      timestamp: new Date(),
    });
    await this.audit(actor, 'account.created', account.id, {
      email: account.email,
      username: account.username,
      roles: account.roles,
    });
    return account;
  }

  private audit(actor: ObjectId | null, action: AuditAction, target: ObjectId, changes: Record<string, unknown>) {
    return this.dispatchSideEffect<AuditLoggedAsyncEvent>([AsyncEventContexts.Report], {
      id: ObjectId.generate(ObjectType.Event),
      type: AuditAsyncEventType.Logged,
      payload: { actor, action, target, changes },
      timestamp: new Date(),
    });
  }

  /** The change already happened, so a failed side-effect dispatch is logged, not returned. */
  private async dispatchSideEffect<T extends AccountCreatedAsyncEvent | AuditLoggedAsyncEvent>(contexts: string[], event: T) {
    await this.dispatcher
      .dispatch<T>(contexts, event, { category: 'LOW' })
      .catch((error: unknown) =>
        this.logger.warn(`${event.type} not dispatched: event=${event.id.toString()} ${describe(event)} error=${String(error)}`)
      );
  }

  private async getOrThrow(request: DataloaderContext, id: ObjectId): Promise<Account> {
    const account = await this.dataloaders.dataloader(request, 'Account').load(id);
    if (!account) throw new NotFoundException('account not found');
    return account;
  }
}

/** Request bodies leave unsent optional fields `undefined`; the audit records only what was sent. */
function defined(values: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

function describe(event: AccountCreatedAsyncEvent | AuditLoggedAsyncEvent): string {
  return 'action' in event.payload
    ? `action=${event.payload.action} target=${event.payload.target.toString()}`
    : `account=${event.payload.account.toString()}`;
}
