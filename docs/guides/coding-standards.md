# Coding standards

Based on the freeCodeCamp guide *How to Write Clean Code*, SOLID, DRY and lessons from production reviews.
The `clean-code-review` skill applies this checklist automatically.

## Priorities

1. **Effective** — it solves the problem correctly (tests prove it).
2. **Efficient** — reasonable time/space; no N+1 queries, no whole-collection loads.
3. **Simple** — a newcomer can follow each line; one obvious place to change a feature.

## Naming and formatting

- Intention-revealing names: `calculateTotalWithTax(basePrice, taxRate)`, not `ab(a, b)`.
- Functions are verbs (`createMemberAccount`), values are nouns (`refreshTokenTtlSeconds`), booleans read as
  questions (`isFirstDeposit`, `exists`).
- camelCase for values, PascalCase for types/classes, `SCREAMING_SNAKE_CASE` for module constants.
- Prettier formats; oxlint lints. Don't hand-format.
- Clarity over brevity: a named helper beats a clever one-liner.

## Functions and classes

- Small, one level of abstraction, early returns instead of nested `if`s.
- **Single responsibility**: controllers map HTTP ↔ use cases; services hold use cases; repositories persist;
  filters map domain errors → HTTP.
- No magic numbers or strings → named constants (`DEFAULT_PORT`, `PASSWORD_MIN_LENGTH`).
- Expose and consume only what you need (narrow interfaces, destructuring).
- No `console.log` — use Nest `Logger`. Never log secrets, tokens or personal data.

## SOLID in this codebase

| Principle | Concretely |
|---|---|
| Single responsibility | `AuthService` (use cases) vs `TokenService` (signing) vs `PasswordHasher` (hashing) |
| Open/closed | New storage = new `Repository<T>` implementation; services don't change |
| Liskov substitution | Every repository passes `repository.contract.ts` |
| Interface segregation | `LoginThrottler`, `PasswordHasher`, `SerializerLike` are tiny interfaces |
| Dependency inversion | Services depend on Symbol tokens (`AuthTokens.*`), never `new` infrastructure |

## DRY

- Wiring shared by services lives in `@exodus/nestjs-infra` (Redis, Arque options, async events, bootstrap,
  HTTP conventions) — never copy a provider factory between apps.
- Single source of truth: path aliases in `tsconfig.base.json` (Jest and Rollup read them), cross-service
  contracts in `@exodus/common`, config keys in `.env.sample`.
- Repeated test setup becomes a fixture (`apps/auth/tests/app/fixture.ts`) and data generators
  (`tests/helpers/generate-*.ts`).
- Don't DRY coincidental similarity: two things that change for different reasons stay separate.

## Comments and docs

- Comment *why*, not *what*. Public functions/classes get a one-line doc comment.
- No commented-out code — except the deliberate MongoDB/PostgreSQL switch blocks.
- Architecture decisions go in ADRs; behaviour changes update `docs/`.

## Errors

- Errors extend `DomainError` (`@exodus/common`) with a `kind` and a stable `code`; services throw them.
  The global `AllExceptionsFilter` (`@exodus/nestjs-infra`) maps kind → HTTP status and responds
  `{ error: { code, message } }`. Register it per entry module with `AllExceptionsFilterProvider`.
- Never swallow errors silently; if you intentionally ignore one (e.g. `DuplicateKeyError` on replay), say why.

## Logging

- Use `@exodus/logger`: `new Logger([SERVICE_NAME, 'Context']).info('account created', { account })`.
  Nest's own logs and `new Logger(Context)` from `@nestjs/common` go through the same logger
  (`NestLogger`, installed by `startHttpApp` / `startApplicationContext`).
- Message = what happened, in lowercase; details go in the data object, never string-concatenated.
- Secrets are redacted automatically (`password`, `token`, `secret`, `authorization`, `apiKey`, `*hash`…);
  still never log request bodies wholesale.
- `LOG_LEVEL` (`error|warn|info|verbose|debug`, default `info`) and `LOG_FORMAT` (`text` locally, `json`
  in production for log aggregation).

## Folder structure

Feature-based, not type-based:

```
apps/<service>/src/
  apps/app/                  controllers, DTOs (mode: app); dispatches async events for side effects
  apps/async-event/          <domain>-async-event.service.ts consumers (mode: asyncevent)
  apps/<name>-projection/    module, handlers/<event>.handler.ts (one per event), libs/types.ts (mode: projection);
                             <name> is the source aggregate, also in another service (auth's account-projection)
  features/<x>/              <x>.service.ts (commands), <x>-query.service.ts (reads), module,
                             repositories/{<x>.repository.ts (entity + interface), mongodb/, postgresql/},
                             libs/{tokens.ts, config.ts}
packages/common/src/errors/   DomainError base + every error class, one file per domain
  libs/config.ts             SERVICE_NAME, DEFAULT_PORT, service config keys (database modules are inline
                             in the entry modules: MongoDB active, PostgreSQL commented)
  program.ts                 CLI options (`--mode`, `--projections`)
  main.ts                    bootstrap(): one `if (options.mode === …)` block per mode
apps/<service>/tests/        integration tests (see testing.md)
```

## TypeScript specifics

- `import type` for anything used only as a type — mandatory in decorated constructors/methods (SWC emits
  metadata and the bundle breaks otherwise).
- Prefer `unknown` over `any`; narrow with type guards.
- Config through `ConfigService`, not `process.env` (except bootstrap).
