# 0001 — Use an Nx monorepo with one image per service started in modes

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

Several NestJS services share infrastructure code (config, persistence, messaging, auth). Each service has
different runtime roles: HTTP API, Kafka consumers, projections, which scale differently.

## Decision

- Nx + pnpm monorepo: `apps/*` (deployables), `packages/*` (`@exodus/*` libraries), path aliases in
  `tsconfig.base.json` as the single source of truth.
- Each service builds to **one bundle** (`tools/rollup/service.config.mjs`) and is started with
  `--mode app | asyncevent | projection` from a `main.ts` with a `bootstrap()` that has one
  block per mode, options in `src/program.ts`) using helpers from `@exodus/nestjs-infra`.

## Alternatives considered

| Option | Why not |
|---|---|
| Polyrepo per service | Shared code would need publishing/versioning for every change |
| One process doing everything | Can't scale consumers/projections independently; one failure stops all |
| Separate apps per mode | Duplicates modules and config; drifts |

## Consequences

- Positive: shared wiring is written once; modes scale independently; one image to build per service.
- Negative: every mode loads the whole bundle; mode-specific modules must stay minimal.
