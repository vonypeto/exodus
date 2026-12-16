import { Controller, Get, Header } from '@nestjs/common';
import type { JSONWebKeySet } from 'jose';
import { Public } from '@exodus/auth-guard';
import { TokenService } from '../../../features/token/token.service';

/** Public keys other services use to verify access tokens (`AUTH_JWKS_URL`). */
@Controller('.well-known')
@Public()
export class JwksController {
  constructor(private readonly tokens: TokenService) {}

  @Get('jwks.json')
  @Header('Cache-Control', 'public, max-age=300')
  jwks(): JSONWebKeySet {
    return this.tokens.publicJwks();
  }
}
