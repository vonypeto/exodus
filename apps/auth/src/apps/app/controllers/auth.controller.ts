import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AsyncEventDispatcherService } from '@exodus/async-event-module';
import { CurrentUser, Public } from '@exodus/auth-guard';
import type { AuthUser } from '@exodus/auth-guard';
import {
  AuthAsyncEventTargets,
  AuthAsyncEventType,
  RegistrationUnavailableError,
} from '@exodus/common';
import type { MemberRegisteredAsyncEvent } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { AuthService } from '../../../features/auth/auth.service';
import type { ClientInfo, Me, TokenPair } from '../../../features/auth/auth.types';
import { LoginDto, RefreshDto, RegisterDto } from '../dto/auth.dto';

function clientInfo(request: Request): ClientInfo {
  return { ip: request.ip, userAgent: request.header('user-agent') };
}

/** Domain errors thrown below are mapped to HTTP by the global `AllExceptionsFilter`. */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly dispatcher: AsyncEventDispatcherService
  ) {}

  /**
   * The account service creates the member account when it consumes
   * `MemberRegistered` (eventual consistency: `GET /accounts/me` can 404 for a
   * moment). If the event cannot be published, the registration is undone.
   */
  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() input: RegisterDto, @Req() request: Request): Promise<TokenPair> {
    const { account, email, username, tokens } = await this.auth.register(input, clientInfo(request));

    try {
      await this.dispatcher.dispatch<MemberRegisteredAsyncEvent>(
        [...AuthAsyncEventTargets[AuthAsyncEventType.MemberRegistered]],
        {
          id: ObjectId.generate(),
          type: AuthAsyncEventType.MemberRegistered,
          payload: { account, email, username },
          timestamp: new Date(),
        },
        { category: 'HIGH' }
      );
    } catch (error) {
      // Still answer 503 if the rollback itself fails; the service logs what was left behind.
      await this.auth.cancelRegistration(account).catch(() => undefined);
      throw new RegistrationUnavailableError({ cause: error });
    }
    return tokens;
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  login(@Body() input: LoginDto, @Req() request: Request): Promise<TokenPair> {
    return this.auth.login(input, clientInfo(request));
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  refresh(@Body() input: RefreshDto, @Req() request: Request): Promise<TokenPair> {
    return this.auth.refresh(input.refreshToken, clientInfo(request));
  }

  /** Revokes the current session (its refresh token stops working immediately). */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.logout(ObjectId.from(user.sessionId));
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<Me> {
    return this.auth.me(user.id);
  }
}
