import { INestApplicationContext, Logger, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Command } from 'commander';
import { writeFileSync } from 'fs';
import path from 'path';
import { configureHttpApp } from './http';

export type ServiceMode = 'app' | 'async' | 'projection';

export type ServiceDefinition = {
  /** Service name used in logs and consumer group ids. */
  name: string;
  /** HTTP API module (mode `app`). */
  app?: Type<unknown>;
  /** Async-event consumer module (mode `async`). */
  async?: Type<unknown>;
  /** Projection modules by id (mode `projection --projections <id...>`). */
  projections?: Record<string, Type<unknown>>;
  defaultPort?: number;
};

type CliOptions = { mode: ServiceMode; projections: string[] };

const DEFAULT_PORT = 3000;
const HEALTH_FILE = './health';

function parseCli(argv: string[]): CliOptions {
  const program = new Command()
    .option('-m, --mode <mode>', 'app | async | projection', process.env['MODE'] ?? 'app')
    .option(
      '-p, --projections <ids...>',
      'projections to start',
      process.env['PROJECTIONS']?.split(',') ?? []
    )
    .allowUnknownOption()
    .parse(argv);
  return program.opts<CliOptions>();
}

/** Signals readiness to file-based Kubernetes/Docker probes. */
export function writeHealthFile() {
  try {
    writeFileSync(path.resolve(process.cwd(), HEALTH_FILE), 'OK');
  } catch {
    // Read-only file systems are fine: probes are optional locally.
  }
}

async function startContext(module: Type<unknown>): Promise<INestApplicationContext> {
  const context = await NestFactory.createApplicationContext(module);
  context.enableShutdownHooks();
  await context.init();
  return context;
}

/**
 * Starts one process of a service in the requested mode.
 *
 * `node main.js --mode app`                      HTTP API
 * `node main.js --mode async`                    async-event consumers
 * `node main.js --mode projection -p account`    Arque projections
 */
export async function runService(service: ServiceDefinition, argv = process.argv) {
  const logger = new Logger(service.name);
  const options = parseCli(argv);

  switch (options.mode) {
    case 'app': {
      if (!service.app) throw new Error(`${service.name} has no 'app' mode`);
      const app = await NestFactory.create(service.app);
      configureHttpApp(app);
      const port = Number(process.env['PORT'] ?? service.defaultPort ?? DEFAULT_PORT);
      await app.listen(port);
      logger.log(`HTTP listening on :${port}`);
      break;
    }
    case 'async': {
      if (!service.async) throw new Error(`${service.name} has no 'async' mode`);
      await startContext(service.async);
      logger.log('async-event consumers started');
      break;
    }
    case 'projection': {
      const available = service.projections ?? {};
      const ids = options.projections.length > 0 ? options.projections : Object.keys(available);
      for (const id of ids) {
        const module = available[id];
        if (!module) throw new Error(`unknown projection: ${id}`);
        await startContext(module);
        logger.log(`projection started: ${id}`);
      }
      break;
    }
    default:
      throw new Error(`unknown mode: ${String(options.mode)}`);
  }

  writeHealthFile();
}
