import { DynamicModule, FactoryProvider, Module, ModuleMetadata } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@exodus/config';
import { AuthGuardModuleOptions, remoteJwksOptions } from './config';
import { InternalApiKeyGuard } from './internal-api-key.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthGuardTokens } from './tokens';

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
      useFactory: remoteJwksOptions,
      inject: [ConfigService],
    });
  }
}
