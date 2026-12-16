# 009 — Platform upgrade: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

All dependencies live in the root `package.json` (internal packages declare none), so one lockfile gives one
version of each library. Upgrades go one family at a time in dependency order, each verified with the full
check set before the next ([validation.md](../../../guides/validation.md)). The Node 24 baseline, the
single-version layout and the major upgrades are done; what is left is the deprecation sweep and the two
pinned libraries.

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Runtime baseline | `.nvmrc` (24), `package.json` `engines` (node >=24, pnpm >=10), `packageManager` (pnpm 10.24.0), `Dockerfile` `NODE_IMAGE=node:24-alpine` | changed |
| All dependencies, one version each | root `package.json`, `pnpm-lock.yaml` | changed |
| ESM-only libraries under Jest | `jest.config.js` (`ESM_ONLY_PACKAGES`) | changed |
| Service bundles | `apps/{auth,account,report}/rollup.config.mjs`, `tools/rollup/service.config.mjs` | changed |
| Kafka partition hash (`ohash` `murmurHash`) | `packages/arque/src/adapters/kafka/index.ts` | reused |

**Versions today** (root `package.json`):

| Family | Version |
|---|---|
| Node / pnpm | 24 / 10.24.0 |
| NestJS (`@nestjs/*`) | ^12.7.0 (`@nestjs/mongoose` ^12.0.2), ESM-only |
| TypeScript / SWC / Nx | ~6.0.3 / ~1.16.31 / 24.1.1 |
| Jest / Vitest / Vite | ^30.5.2 / ^5.1.2 / ^8.4.4 |
| Mongoose / mongodb / mongodb-memory-server | ^8.24.15 / ^6.22.0 / ^12.0.0 |
| ioredis / BullMQ / Redlock | ^6.2.0 / ^6.7.15 / `@sesamecare-oss/redlock` ^1.4.0 |
| kafkajs | ^2.2.4 |
| jose / p-queue / commander / helmet / lru-cache | ^6.3.1 / ^10.0.0 / ^15.1.0 / ^9.0.0 / 11.6.0 |
| Express | ^5.3.0 |
| drizzle-orm / pg | ^0.45.4 / ^8.23.1 |
| Prettier / oxlint | ^3.10.3 / ^1.98.0 |
| React | ^19.3.1 |

## Data and events

None. FR-5: the Kafka partition hash must not change (see the `ohash` pin).

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| An ESM-only major under Jest | `Cannot use import statement outside a module` | Add it to `ESM_ONLY_PACKAGES` ([troubleshooting](../../../runbooks/troubleshooting.md)) |
| Bundle boots but DI fails | Decorator metadata missing after a toolchain change | Bundle-boot check in AC3 catches it; fix in the rollup config |
| A family cannot be upgraded | Tests red | Pin it with a reason and an unblock condition (table below) |
| Hash library changes output | Aggregates move partitions, per-aggregate order breaks | Pinned; replacement must be output-identical |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | manual: compare `.nvmrc`, `package.json` `engines`, `Dockerfile` `NODE_IMAGE` |
| AC2 | manual: `pnpm why <lib>`; `packages/*/package.json` have no dependency fields |
| AC3 | `checks` job in `.github/workflows/ci.yaml` (typecheck, lint, `pnpm test`, builds, web tests; manual-only); bundle boot: manual ([validation.md](../../../guides/validation.md)); smoke test: `tools/e2e/smoke.sh` (manual) |
| AC4 | not covered: no check reads `pnpm install` deprecation output |
| AC5 | not covered: no lint rule or script for `@deprecated` usage |

## Tasks

- [x] Node 24 LTS baseline (`.nvmrc`, `engines`, `Dockerfile`, `packageManager`)
- [x] Single-version dependencies; internal packages declare none
- [x] Replace unmaintained `redlock` beta → `@sesamecare-oss/redlock`, `yamljs` → `yaml`
- [x] NestJS 12 (ESM-only)
- [x] ioredis 6, BullMQ 6, mongodb-memory-server 12 (Mongoose kept at 8)
- [x] jose 6, commander 15, helmet 9, p-queue 10, lru-cache 11
- [x] TypeScript 6, Prettier 3, Nx 24
- [ ] Deprecated-package sweep of `pnpm install` output (AC4)
- [ ] Deprecated-API sweep with a repeatable check (AC5)
- [ ] Local MurmurHash3 with output identical to `ohash` 1.x, then drop `ohash`
- [ ] Re-test Mongoose 9 / driver 7 under Jest
- [ ] Move `@open-draft/deferred-promise` to `devDependencies` (only `packages/async-event-module/tests/index.test.ts` imports it)

## Risks and follow-ups

**Pinned versions (with reasons)**

| Package | Kept at | Why | Unblock by |
|---|---|---|---|
| `mongoose` / `mongodb` | 8.x / 6.x | Mongoose 9 brings MongoDB driver 7, whose handshake fails **only inside Jest** ("Missing required sub-document 'driver' in the client metadata document"); the same code works in Node 24 against `mongod`. | Re-test with the next driver 7.x / Jest release, then upgrade and run the full suite. |
| `ohash` | 1.1.6 | 2.x removed `murmurHash`, which picks the Kafka partition per aggregate; another hash would move aggregates to other partitions and break per-aggregate ordering. | A local MurmurHash3 tested against 1.x output, then drop the dependency. |

- Exact pins with no recorded reason: `rollup` 4.53.3, `nx` / `@nx/js` 24.1.1, `flatbuffers` 25.9.23,
  `lru-cache` 11.6.0, `async-mutex` 0.5.0, `bs58` 6.0.0, `debug` 4.4.3, `exponential-backoff` 3.1.3 (spec
  open question).
- `kafkajs` 2.2.4 is the Kafka client for Arque and async events; confirm it is still maintained before
  calling the platform "supported only".
- A native TypeScript compiler (7.x) changes the API some tooling uses; staying on 6.x may need a reason.
