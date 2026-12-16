# 001 — Member registration: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

The account service is the only way to create a member. Both routes call `AccountService.registerMember`, which
claims the email and username in a uniquely indexed `reservations` collection, hashes the password
(`@exodus/password-hasher`) and runs `CreateMemberAccount` on the event-sourced Account aggregate. Auth builds the
sign-in credential from `MemberAccountCreated` in its own account projection. The controller then dispatches
`AccountCreated` and `AuditLogged` as best-effort side effects.

Follows [ADR 0002](../../../adr/0002-event-sourcing-with-arque.md),
[ADR 0003](../../../adr/0003-auth-owns-credentials.md),
[ADR 0009](../../../adr/0009-services-communicate-through-async-events.md) and
[ADR 0010](../../../adr/0010-report-projection-and-audit-async-event.md). Credential flow:
[architecture/auth.md](../../../architecture/auth.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Routes and side-effect dispatch | `apps/account/src/apps/app/controllers/account.controller.ts` (`register`, `create`, `created`) | shared with 003, 004 |
| Input rules | `apps/account/src/apps/app/dto/account.dto.ts` (`RegisterMemberDto`, `CreateMemberDto`) | new for this feature |
| Use case and reservations | `apps/account/src/features/account/account.service.ts`, `apps/account/src/features/reservation/repositories/` | `registerMember` reused by the predefined admin (004) |
| Aggregate rule | `apps/account/src/features/account/aggregates/account.aggregate.ts` (`CreateMemberAccount`) | shared with 003 |
| Read model | `apps/account/src/apps/account-projection/handlers/member-account-created.handler.ts` | — |
| Credential | `apps/auth/src/apps/account-projection/handlers/member-account-created.handler.ts`, `AuthService.createCredential` | — |
| Welcome step | `apps/account/src/apps/async-event/account-async-event.service.ts` (logs only today) | placeholder |
| Shared types and errors | `packages/common/src/types/account.ts`, `packages/common/src/types/async-event/`, `packages/common/src/errors/auth.ts` (`IdentityTakenError`) | shared |
| Web | `apps/web/src/routes/register.tsx`, `apps/web/src/features/auth/register-form.tsx`, `apps/web/src/features/auth/auth-api.ts` (`registerAndSignIn`) | — |

## Data and events

- **Data:** account `reservations` and `accounts`, auth `credentials` (fields in [design.md](design.md#data-model)).
  Migrations: `apps/migration/migrations/mongo/1797406178-create-reservations.ts`,
  `1797388860-create-account-indexes.ts`, `1797388920-account-keyset-pagination-index.ts`,
  `1797388800-create-auth-indexes.ts`, and the `postgres/` equivalents.
- **Domain events (Arque):** `MemberAccountCreated` (projected by account, auth and report).
- **Async events (Kafka):** `AccountCreated` (account), `AuditLogged` with action `account.created` (report).

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Email or username already reserved (also two sign-ups at once) | The unique index rejects the insert, any partial claim is released, `409 IDENTITY_TAKEN` | Uniqueness is enforced by the database, not by the eventually consistent read model |
| Event store save fails | Both claims released, `500` | The visitor can retry with the same values |
| Save fails and the store cannot tell whether the account was saved | Claims kept, logged as `reservations kept, account state unknown` with the account id, `500` | Releasing could let a second account take the email of a saved one; cleaned up by hand |
| Event saved, Kafka publish fails | Claims kept, `500`; projections get the event only after a replay | Dual write ([ADR 0002](../../../adr/0002-event-sourcing-with-arque.md)); fix in [012](../012-reliable-async-events/spec.md) |
| Releasing a claim fails | Logged as `reservations not released`; the value stays taken | Rare; cleaned up by hand |
| `AccountCreated` or `AuditLogged` dispatch fails | Logged warning, still `201` | Side effects are best effort; fix in [012](../012-reliable-async-events/spec.md) |
| Account broker or auth projection down or behind | `POST /auth/login` returns `401` until it catches up | The web app tries sign-in 4 times over about 7.5 s; events wait in the stream |
| Auth projection first starts after accounts already exist | Those accounts never get a credential | Known gap, no backfill ([ADR 0009](../../../adr/0009-services-communicate-through-async-events.md)); deploy auth's projection first |
| Welcome handler throws | Event redelivered (offset not committed); deduplicated by event id for 24 h | At-least-once delivery, idempotent handler |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | `apps/account/tests/app/post-accounts-register.spec.ts`, `apps/account/src/features/account/account.service.spec.ts` |
| AC2 | `apps/account/tests/app/post-accounts-register.spec.ts` (`409 IDENTITY_TAKEN`) |
| AC3 | partly: `apps/account/src/features/account/account.service.spec.ts` checks the unused email is not claimed; no second registration with it is made |
| AC4 | partly: `apps/account/src/features/account/account.service.spec.ts` checks the claims are released; registering again is not exercised |
| AC5 | partly: `apps/account/tests/app/post-accounts-register.spec.ts` (`400`); that no account is created is not asserted |
| AC6 | partly: `apps/account/tests/app/post-accounts-register.spec.ts` (`400`); that no account is created is not asserted |
| AC7 | `apps/account/tests/app/post-accounts.spec.ts` |
| AC8 | `apps/account/tests/app/post-accounts.spec.ts` (`403` member, `401` anonymous) |
| AC9 | `apps/auth/tests/account-projection/account-projection.spec.ts`; end to end: `tools/e2e/smoke.sh` |
| AC10 | `apps/account/tests/app/post-accounts-register.spec.ts` |
| AC11 | `apps/account/tests/async-event/account-created.spec.ts` |
| AC12 | not covered |
| AC13 | partly: `apps/web/tests/forms.test.tsx` ("sign-in keeps failing…", "a lock-out (429)…") covers sign-in retries that fail; a registration that signs in and lands on the account page is not tested |

Also: `apps/account/src/features/account/aggregates/account.aggregate.spec.ts` (hash in the event, not in the
state), `apps/account/tests/account-projection/account-projection.spec.ts` (read model, replay-safe),
`apps/auth/src/features/auth/auth.service.spec.ts` (credential replay and duplicate identity).

## Tasks

- [x] `registerMember` with reservations, hashing and `CreateMemberAccount`
- [x] `POST /accounts/register` and admin `POST /accounts`
- [x] Account read model and auth credential projections
- [x] `AccountCreated` welcome placeholder and `AuditLogged` on creation
- [x] Web registration page with sign-in retry
- [x] Update ADR 0009 and `docs/architecture/overview.md`: uniqueness uses reservations, not the read model
- [ ] Add test for AC3: after the `409`, the unused email registers successfully
- [ ] Add test for AC4: a failed save, then the same email and username register successfully
- [ ] Add test for AC5 and AC6: after a `400` (invalid input, or self-assigned roles), no account or reservation
  exists
- [ ] Add test for AC12: creation dispatches `AuditLogged` (`account.created`, actor `null` or the admin)
- [ ] Add test for AC13: the web registration flow, including the sign-in retry on `401`

## Risks and follow-ups

- The password hash sits in the immutable event store and stream
  ([ADR 0003](../../../adr/0003-auth-owns-credentials.md)).
- If the publish fails after the save, the caller gets `500` although the account exists; a retry then gets `409`.
- If a save fails and the store cannot tell whether the account was saved, the email and username stay
  reserved and the account id is logged for clean-up by hand; nothing removes them on its own.
- No registration rate limit, so accounts can be spammed: add a per-IP limit in Redis, like auth's login
  throttler.
- Reservations are never released ([spec](spec.md) FR-4): a deleted account's email and username can never
  be used again. If users need to re-register, release the keys on delete.
- An admin can send an empty `roles` list and create an account with no role ([spec](spec.md) FR-2): reject
  an empty list.
- No backfill for projections that start late ([backlog](../../backlog.md)).
- UI gap: the backoffice "New account" form gives one role (Member or Admin); an account with several roles
  can only be created through the API.
