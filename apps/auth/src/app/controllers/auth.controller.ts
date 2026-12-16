import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseFilters,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser, Public } from '@exodus/auth-guard';
import type { AuthUser } from '@exodus/auth-guard';
import { ObjectId } from '@exodus/object-id';
import { AuthService } from '../../features/auth/auth.service';
import type { ClientInfo, Me, TokenPair } from '../../features/auth/auth.types';
import { AuthExceptionFilter } from '../auth-exception.filter';
import { LoginDto, RefreshDto, RegisterDto } from '../dto/auth.dto';

function clientInfo(request: Request): ClientInfo {
  return { ip: request.ip, userAgent: request.header('user-agent') };
}

@Controller('auth')
@UseFilters(AuthExceptionFilter)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  register(@Body() input: RegisterDto, @Req() request: Request): Promise<TokenPair> {
    return this.auth.register(input, clientInfo(request));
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
