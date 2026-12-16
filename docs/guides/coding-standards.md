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
| Interface segregation | `AccountClient`, `LoginThrottler`, `SerializerLike` are tiny interfaces |
| Dependency inversion | Services depend on Symbol tokens (`AuthTokens.*`), never `new` infrastructure |

## DRY

- Wiring shared by services lives in `@exodus/nestjs-infra` (Redis, Arque options, async events, bootstrap,
  HTTP conventions) — never copy a provider factory between apps.
- Single source of truth: path aliases in `tsconfig.base.json` (Jest and Rollup read them), cross-service
  contracts in `@exodus/common`, config keys in `.env.sample`.
- Repeated test setup becomes a fixture (`apps/auth/test/auth-test.fixture.ts`).
- Don't DRY coincidental similarity: two things that change for different reasons stay separate.

## Comments and docs

- Comment *why*, not *what*. Public functions/classes get a one-line doc comment.
- No commented-out code — except the deliberate MongoDB/PostgreSQL switch blocks.
- Architecture decisions go in ADRs; behaviour changes update `docs/`.

## Errors

- Throw domain errors (`IdentityTakenError`) from services; map them once in an exception filter.
- Never swallow errors silently; if you intentionally ignore one (e.g. `DuplicateKeyError` on replay), say why.

## Folder structure

Feature-based, not type-based:

```
apps/<service>/src/
  app/            controllers, DTOs, exception filters (mode: app)
  async/          async-event handlers (mode: async)
  projections/    projection modules + handlers (mode: projection)
  features/<x>/   service, module, types, repositories/{mongodb,postgresql}, libs/{tokens,errors}
  libs/           service-level constants and persistence composition
  main.ts         runService({...})
```

## TypeScript specifics

- `import type` for anything used only as a type — mandatory in decorated constructors/methods (SWC emits
  metadata and the bundle breaks otherwise).
- Prefer `unknown` over `any`; narrow with type guards.
- Config through `ConfigService`, not `process.env` (except bootstrap).
