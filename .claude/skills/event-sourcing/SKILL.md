---
name: event-sourcing
description: Add or change commands, events, aggregate state and projection handlers in the Exodus Arque event-sourcing setup (e.g. the Account aggregate), plus integration events for other services. Use when a change touches aggregates/, projections/, EventType in @exodus/common, or async events between services.
---

# Event sourcing with Arque

Reference implementation: `apps/account/src/features/account/aggregates/account.aggregate.ts`
and `apps/account/src/apps/account-projection/`.

## Add a command + event

1. **Event type id** in `packages/common/src/types/event.ts`:
   `NewThing = (AggregateType.Account << 8) | <next unused number>`. Once deployed, never renumber or reuse
   an id: add a new event type and keep handling the old one until no stored event uses it (before the
   first deployment, unused ids can simply be removed).
2. **Event payload type** in `packages/common/src/types/account.ts`. **No secrets** (passwords, tokens,
   card data) — events are immutable and fan out.
3. **Command** in the aggregate file: add to the `AccountCommand` enum and a `Command<...>` type.
4. **Command handler** (business rules, pure): validate against `ctx.state` / `ctx.aggregate.version`,
   throw a domain error, return `{ type: EventType.X, body }`.
5. **Event handler** (state transition, pure): return the new state; set `updatedAt: event.timestamp`.
6. **Service method**: `const agg = await this.aggregates.load(id.buffer); await agg.process({ type, args }, id.buffer)`.
   Guard no-ops in the service (Arque must not receive an empty event list).
7. **Projection handler**: one file per event,
   `src/apps/<name>-projection/handlers/<event-name>.handler.ts` exporting `<Event>EventHandler`
   (`ProjectionEventHandler<Event, State>`; the state type lives in `libs/types.ts`), added to
   `<NAME>_PROJECTION_HANDLERS` in the projection module. Idempotent (treat `DuplicateKeyError` on
   create as "already applied"; updates set absolute values).
8. **Tests**: unit-test command and event handlers directly (`account.aggregate.spec.ts` pattern); projection
   handlers in `apps/<svc>/tests/<name>-projection/` with `InMemoryRepository` and event generators from
   `tests/helpers/`.

## Integration events (other services react)

- Define in `packages/common/src/types/async-event/<domain>.ts`: the type constant
  (`AccountAsyncEventType`), the target contexts (`AccountAsyncEventTargets`) and the payload type.
- Dispatch from the **entry layer** (controllers, async-event services) with `AsyncEventDispatcherService`,
  only when the command reports a real change (`{ created }` / `{ changed }`). Features never dispatch.
- Consume in `src/apps/async-event/<domain>-async-event.service.ts` with
  `@AsyncEventHandler(type, { deduplication: { ttl } })` (mode `asyncevent`); handlers must be idempotent.

## Known limitation

Arque saves events then publishes to Kafka (dual write). Don't rely on "exactly once"; design consumers to
tolerate duplicates and gaps (see `docs/adr/0002-event-sourcing-with-arque.md`).
