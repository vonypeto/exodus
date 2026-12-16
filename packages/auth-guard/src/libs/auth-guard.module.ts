import { DynamicModule, FactoryProvider, Module, ModuleMetadata } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { createRemoteJWKSet } from 'jose';
import { ConfigService } from '@exodus/config';
import { InternalApiKeyGuard } from './internal-api-key.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthGuardModuleOptions, AuthGuardTokens } from './types';

export type AuthGuardModuleAsyncOptions = Pick<ModuleMetadata, 'imports'> & {
  useFactory: (
    ...args: never[]
  ) => AuthGuardModuleOptions | Promise<AuthGuardModuleOptions>;
  inject?: FactoryProvider['inject'];
};

/**
 * Registers `JwtAuthGuard` globally (opt out with `@Public()`).
 *
 * Services other than auth use `forRemoteJwks()`; the auth service passes its
 * own local key set with `forRootAsync()`.
 */
@Module({})
export class AuthGuardModule {
  static forRootAsync(options: AuthGuardModuleAsyncOptions): DynamicModule {
    return {
      global: true,
      module: AuthGuardModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: AuthGuardTokens.Options,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        InternalApiKeyGuard,
      ],
      exports: [AuthGuardTokens.Options, InternalApiKeyGuard],
    };
  }

  /** Verifies tokens with the auth service's `/.well-known/jwks.json`. */
  static forRemoteJwks(): DynamicModule {
    return AuthGuardModule.forRootAsync({
      useFactory: (config: ConfigService) => ({
        keys: createRemoteJWKSet(new URL(config.getString('AUTH_JWKS_URL') as string)),
        issuer: config.getString('AUTH_JWT_ISSUER') as string,
        audience: config.getString('AUTH_JWT_AUDIENCE') as string,
      }),
      inject: [ConfigService],
    });
  }
}
