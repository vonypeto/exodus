import {
  INestApplication,
  INestApplicationContext,
  ShutdownSignal,
  Type,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Command } from 'commander';
import { writeFileSync } from 'fs';
import path from 'path';
import { NestLogger } from '@exodus/logger';
import { configureHttpApp } from './http';

/**
 * Building blocks for each service's `main.ts` (one bundle, one `bootstrap()`
 * with an `if (options.mode === …)` block per mode). The blocks
 * live here so every service starts, shuts down and reports health the same way.
 */

/** Process modes: HTTP API, async-event consumers, Arque projections. */
export const ServiceMode = {
  App: 'app',
  AsyncEvent: 'asyncevent',
  Projection: 'projection',
} as const;

export type ServiceMode = (typeof ServiceMode)[keyof typeof ServiceMode];

export type ServiceOptions = { mode: ServiceMode; projections: string[] };

/** Kubernetes sends SIGTERM; local Ctrl+C sends SIGINT. */
export const SHUTDOWN_SIGNALS = [
  ShutdownSignal.SIGHUP,
  ShutdownSignal.SIGINT,
  ShutdownSignal.SIGTERM,
];

const HEALTH_FILE = './health';

/** `--mode <app|asyncevent|projection> [--projections a,b]` (or `MODE` / `PROJECTIONS` env). */
export function parseServiceOptions(argv: string[] = process.argv): ServiceOptions {
  const modes = Object.values(ServiceMode).join(' | ');
  const options = new Command()
    .option('-m, --mode <mode>', modes, process.env['MODE'] ?? ServiceMode.App)
    .option(
      '-p, --projections <ids...>',
      'projections to start',
      process.env['PROJECTIONS']?.split(',') ?? []
    )
    .allowUnknownOption()
    .parse(argv)
    .opts<ServiceOptions>();

  if (!(Object.values(ServiceMode) as string[]).includes(options.mode)) {
    throw new Error(`unknown mode '${options.mode}', expected ${modes}`);
  }
  return {
    mode: options.mode,
    projections: options.projections.flatMap((id) => id.split(',')).filter(Boolean),
  };
}

/** Readiness signal for file-based Kubernetes/Docker probes (non-HTTP modes). */
export function writeHealthFile() {
  try {
    writeFileSync(path.resolve(process.cwd(), HEALTH_FILE), 'OK');
  } catch {
    // Read-only file systems are fine: probes are optional locally.
  }
}

/**
 * Creates, configures and starts an HTTP app; returns it once listening.
 * Framework logs are buffered until `@exodus/logger` is installed, so every
 * line uses one format (text locally, JSON in production).
 */
export async function startHttpApp(
  module: Type<unknown>,
  options: { service: string; port: number }
): Promise<INestApplication> {
  const app = await NestFactory.create(module, { bufferLogs: true });
  app.useLogger(new NestLogger(options.service));
  app.enableShutdownHooks(SHUTDOWN_SIGNALS);
  configureHttpApp(app);
  await app.listen(options.port);
  return app;
}

/** Starts a module without HTTP (consumers, projections), with the same logger. */
export async function startApplicationContext(
  module: Type<unknown>,
  options: { service: string }
): Promise<INestApplicationContext> {
  const context = await NestFactory.createApplicationContext(module, { bufferLogs: true });
  context.useLogger(new NestLogger(options.service));
  context.enableShutdownHooks(SHUTDOWN_SIGNALS);
  await context.init();
  return context;
}

/** `PORT` env, else the service default. */
export function httpPort(defaultPort: number): number {
  const port = Number.parseInt(process.env['PORT'] ?? '', 10);
  return Number.isFinite(port) ? port : defaultPort;
}
