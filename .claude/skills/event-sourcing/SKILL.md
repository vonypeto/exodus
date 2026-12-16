---
name: event-sourcing
description: Add or change commands, events, aggregate state and projection handlers in the Exodus Arque event-sourcing setup (e.g. the Account aggregate), plus integration events for other services. Use when a change touches aggregates/, projections/, EventType in @exodus/common, or async events between services.
---

# Event sourcing with Arque

Reference implementation: `apps/account/src/features/account/aggregates/account.aggregate.ts`
and `apps/account/src/projections/account/`.

## Add a command + event

1. **Event type id** in `packages/common/src/types/event.ts`:
   `NewThing = (AggregateType.Account << 8) | <next unused number>`. Never renumber/reuse; mark retired ids
   `@deprecated`.
2. **Event payload type** in `packages/common/src/types/account.ts`. **No secrets** (passwords, tokens,
   card data) — events are immutable and fan out.
3. **Command** in the aggregate file: add to the `AccountCommand` enum and a `Command<...>` type.
4. **Command handler** (business rules, pure): validate against `ctx.state` / `ctx.aggregate.version`,
   throw a domain error, return `{ type: EventType.X, body }`.
5. **Event handler** (state transition, pure): return the new state; set `updatedAt: event.timestamp`.
6. **Service method**: `const agg = await this.aggregates.load(id.buffer); await agg.process({ type, args }, id.buffer)`.
   Guard no-ops in the service (Arque must not receive an empty event list).
7. **Projection handler** in `projections/<name>/…handlers.ts`: idempotent (treat `DuplicateKeyError` on
   create as "already applied"; updates set absolute values). Register it in the handlers array.
8. **Tests**: unit-test command and event handlers directly (`account.aggregate.spec.ts` pattern) and the
   projection with `InMemoryRepository`.

## Integration events (other services react)

- Define in `@exodus/common` (`AccountIntegrationEvents`, `AsyncEventContexts`, payload type).
- Publish through the feature's publisher interface (`AccountEventsPublisher`), never the dispatcher directly
  from controllers.
- Consume with `@AsyncEventHandler(name, { deduplication: { ttl } })` in the consumer's `async` module;
  handler must be idempotent.

## Known limitation

Arque saves events then publishes to Kafka (dual write). Don't rely on "exactly once"; design consumers to
tolerate duplicates and gaps (see `docs/adr/0002-event-sourcing-with-arque.md`).
