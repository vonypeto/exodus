# EPIC-004 — Platform upgrade and deprecation removal

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Goal:** run on supported versions only, with no deprecated APIs, options or packages.
- **Out of scope:** behaviour changes; each upgrade must keep every test green.

## Stories

### 004.1 — Node 24 LTS baseline

- **Status:** done

**Acceptance criteria:** `engines.node >= 24`, `.nvmrc` 24, the root `Dockerfile` on `node:24-alpine`, `packageManager` pinned.

### 004.2 — Single-version dependencies

- **Status:** done

**Acceptance criteria:** internal packages declare no dependencies; one version of each library is installed;
unused packages removed; unmaintained ones replaced (`redlock` beta → `@sesamecare-oss/redlock`, `yamljs` → `yaml`).

### 004.3 — Major upgrades

- **Status:** planned

**Acceptance criteria**

1. **Given** each upgrade family (NestJS, Mongoose + mongodb-memory-server, ioredis + BullMQ, Nx, TypeScript,
   Prettier, ESM-only libraries) **When** it is applied **Then** typecheck, lint and all tests pass and both
   bundles boot.
2. **Given** `pnpm install` **Then** it reports no deprecated packages we can remove.
3. **Given** the TypeScript language service **Then** no code uses a `@deprecated` API.

## Technical analysis

One family per change, in dependency order, verified before the next:

```mermaid
sequenceDiagram
    participant D as Developer / agent
    participant P as pnpm
    participant V as Verification
    loop each upgrade family
        D->>P: pnpm docker:up --latest <family>
        D->>D: fix compile errors and deprecations
        D->>V: typecheck, lint, contract on 3 drivers, integration specs, bundle boot
        V-->>D: green → next family / red → fix or pin with a reason
    end
```

## Pinned versions (with reasons)

| Package | Kept at | Why | Unblock by |
|---|---|---|---|
| `mongoose` / `mongodb` | 8.x / 6.x | Mongoose 9 brings MongoDB driver 7, whose connection handshake fails **only inside Jest** ("Missing required sub-document 'driver' in the client metadata document"); the same code works in Node 24 against `mongod` 8.3. | Re-test with the next driver 7.x / Jest release, then upgrade and run the full suite. |
| `ohash` | 1.x | 2.x removed `murmurHash`, which picks the Kafka partition per aggregate; another hash would move aggregates to other partitions and break per-aggregate ordering. | Replace with a local MurmurHash3 that has the same output (tested against 1.x), then drop the dependency. |

## Risks

- ESM-only majors (jose 6, p-queue 10, commander 15) need Jest transforms or Node `require(esm)`.
- TypeScript 7 (native compiler) changes the API used by some tooling; may stay on the last 6.x with a reason.
