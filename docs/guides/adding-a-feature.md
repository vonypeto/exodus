# Adding a feature

The authoritative step list is the `nestjs-feature` skill
([`.claude/skills/nestjs-feature/SKILL.md`](../../.claude/skills/nestjs-feature/SKILL.md)) — humans and agents
follow the same steps. Summary:

1. Entity type (`<feature>.types.ts`) using `ObjectId` and `Date`.
2. Repository contract `repositories/<feature>.repository.ts` = `Repository<Thing>`.
3. MongoDB implementation in `repositories/mongodb/`, PostgreSQL twin in `repositories/postgresql/`.
4. Migrations for both drivers (`database-migration` skill).
5. Tokens, domain errors, service (depends on the contract via token).
6. Module: Mongo provider active, Postgres provider commented beside it.
7. DTOs, thin controller, exception filter.
8. Tests: service with `InMemoryRepository`; HTTP integration on MongoDB; skipped PostgreSQL twin.
9. Docs: API reference, `.env.sample`, ADR if you made a design decision.

For event-sourced features (commands/events/projections) also follow the `event-sourcing` skill.
