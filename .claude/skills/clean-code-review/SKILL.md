---
name: clean-code-review
description: Review a diff or files in the Exodus repo against clean-code, SOLID, DRY and the project's security and architecture rules, and report findings by severity with file:line and a concrete fix. Use when asked to review, refactor, "make it clean/SOLID/DRY", or before opening a pull request.
---

# Clean code review

Review `git diff main...HEAD` (or the files given). Report **Blocker / Should fix / Nit** with
`path:line`, the rule, and the smallest fix. Verify each finding in the code before reporting it.

## Checklist

**Correctness & safety (Blocker)**
- Secrets or PII in events, logs, responses, or committed files.
- Missing idempotency for event/RPC handlers; non-atomic check-then-write where a compare-and-set
  (`updateMany({ id, field: null }, …)`) or unique index is needed.
- Money/identity state changed by an unauthenticated route; authorization checked after the side effect.
- Interface imported without `import type` into a decorated constructor/method (breaks the bundle).

**SOLID**
- **S**: one reason to change per class; controllers stay thin; no HTTP types in services.
- **O**: new variants added by a new class/strategy, not a growing `if/switch` on a type field.
- **L**: implementations honour the contract (`Repository<T>` contract tests must pass for every impl).
- **I**: depend on the smallest interface (e.g. `SerializerLike`, `LoginThrottler`), not a fat class.
- **D**: depend on abstractions via Symbol tokens; no `new` of infrastructure inside services;
  config via `ConfigService`, not `process.env` (except `main.ts`/bootstrap).

**DRY**
- Repeated wiring belongs in `@exodus/nestjs-infra` or a shared package; repeated test setup in a fixture.
- Don't duplicate across Mongo/Postgres beyond the schema definition — behaviour lives in the base class.

**Clean code** (freeCodeCamp "How to write clean code" + project style)
- Intention-revealing names; verbs for functions, nouns for values; consistent casing.
- Small functions with one level of abstraction; early returns over nested `if`s.
- No magic numbers/strings → named constants; no dead or commented-out code (except the Mongo/Postgres
  switch blocks); no `console.log`.
- Simple over clever. Comments explain a non-obvious *why*; flag redundant ones that restate the code.
- Opexa layout: tokens in `libs/tokens.ts`, config keys/options in `libs/config.ts`, errors in
  `packages/common/src/errors/`, DB modules inline in entry modules (Mongo active, Postgres commented),
  cross-service types in `@exodus/common`, ids via `ObjectId.generate(ObjectType.X)`.
- Tests cover new behaviour (unit with in-memory fakes; integration via `setupFixture()`, data from
  `generate*` helpers).

## Output format

```
Blocker  apps/auth/src/...:42  Secret in event payload — remove `password` from MemberAccountCreated body.
Should   packages/...:10       DIP — inject LoginThrottler via token instead of `new RedisLoginThrottler()`.
Nit      ...
Summary: 1 blocker, 1 should-fix, 2 nits. Typecheck/tests: <ran / not run>.
```
