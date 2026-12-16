---
name: event-sourcing
description: Add or change commands, events, aggregate state and projection handlers in the Exodus Arque event-sourcing setup (e.g. the Account aggregate), cross-service projections, and async events for side effects. Use when a change touches aggregates/, projections/, EventType in @exodus/common, or async events between services, or when asked to "add an event", "add a command", "add a projection handler" or "send an async event".
---

# Event sourcing with Arque

Reference implementation: `apps/account/src/features/account/aggregates/account.aggregate.ts`
and `apps/account/src/apps/account-projection/`.

## Add a command + event

1. **Event type id** in `packages/common/src/types/event.ts`:
   `NewThing = (AggregateType.Account << 8) | <next unused number>`. Once deployed, never renumber or reuse
   an id: add a new event type and keep handling the old one until no stored event uses it (before the
   first deployment, unused ids can simply be removed).
2. **Event payload type** in `packages/common/src/types/account.ts`. **No plaintext secrets** (passwords,
   tokens, card data) — events are immutable and fan out. Only exception: the scrypt `passwordHash` in
   `MemberAccountCreated` for auth's projection; keep it out of aggregate state and read models (ADR 0003).
3. **Command** in the aggregate file: add to the `AccountCommand` enum and a `Command<...>` type.
4. **Command handler** (business rules, pure): validate against `ctx.state` / `ctx.aggregate.version`,
   throw a domain error, return `{ type: EventType.X, body }`.
5. **Event handler** (state transition, pure): return the new state; set `updatedAt: event.timestamp`.
6. **Service method** in `AccountService`: `const agg = await this.aggregates.load(id.buffer);
   await agg.process({ type, args }, id.buffer)`. New aggregate ids: `ObjectId.generate(ObjectType.Account)`.
   Guard no-ops in the service (Arque must not receive an empty event list). A unique value (email,
   username) is reserved before the command and released if it fails (`registerMember`, `features/reservation/`).
7. **Projection handler**: one file per event,
   `src/apps/<name>-projection/handlers/<event-name>.handler.ts` exporting `<Event>EventHandler`
   (`ProjectionEventHandler<Event, State>`; the state type lives in `libs/types.ts`), added to
   `<NAME>_PROJECTION_HANDLERS` in the projection module. Idempotent (treat `DuplicateKeyError` on
   create as "already applied"; updates set absolute values).
8. **Tests**: unit-test command and event handlers directly (`account.aggregate.spec.ts` pattern); projection
   handlers in `apps/<svc>/tests/<name>-projection/` with `InMemoryRepository` and event generators from
   `tests/helpers/`.

## Another service needs this state (projection)

State another service must own (e.g. auth credentials) is a projection in that service, built from these
domain events: `apps/auth/src/apps/account-projection/` (id `auth.projection.account`, started with
`--mode projection --projections account`). The owner's projection broker routes the events to it. Handlers
are idempotent on the aggregate id. Second example: `apps/report/src/apps/account-projection/`
(`report.projection.account`, keeps only what reports need).

## Side effects (async events)

Only for side effects after the fact (welcome email, CRM, analytics, audit log), never to create or share
state (ADR 0009). Examples: `AccountCreated` (`types/async-event/account.ts`) and `AuditLogged`
(`types/async-event/audit.ts`, dispatched by the account controller after every change, consumed by
`apps/report/src/apps/async-event/audit-async-event.service.ts`; ADR 0010).

- Define in `packages/common/src/types/async-event/<domain>.ts`: the type constant (`AccountAsyncEventType`)
  and the payload type.
- Dispatch from the **entry layer** (controllers) with `AsyncEventDispatcherService`, naming the targets:
  `dispatch([AsyncEventContexts.Account], event)`; a list sends one message per service topic. The state
  change already happened, so log a failed dispatch instead of failing the request. Features never dispatch.
- Consume in `src/apps/async-event/<domain>-async-event.service.ts` with
  `@AsyncEventHandler(type, { deduplication: { ttl } })` (mode `asyncevent`, topic `async-event-<context>`);
  handlers must be idempotent.
- Delivery (`packages/async-event-module`): `dispatch` rethrows a failed send; a handler that throws is
  retried (offset not committed), so catch and return for errors that can never succeed; deduplication
  marks an event only after its handler succeeds.

## Known limitation

Arque saves events then publishes to Kafka (dual write). Don't rely on "exactly once"; design consumers to
tolerate duplicates and gaps (see `docs/adr/0002-event-sourcing-with-arque.md`).

## Gotchas

- An async-event handler that throws on every attempt is retried forever and its consumer lag grows; catch
  and return for errors that can never succeed (`docs/runbooks/troubleshooting.md`).
- A new projection sees only events routed after it first starts: accounts created earlier are missing from
  its state (`docs/planning/backlog.md`). Deploy consumers before `account`.
- Projections lag: a login right after registering can get `401` until auth's projection has the credential;
  the web app retries (troubleshooting, feature 001).
- A failed `AuditLogged` dispatch is logged, not retried, so that change is never audited (ADR 0010).
