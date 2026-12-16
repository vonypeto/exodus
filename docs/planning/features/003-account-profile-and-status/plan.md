# 003 — Account profile and status: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

Profile and status changes are commands on the Account aggregate (`UpdateProfile`, `ChangeStatus`);
`AccountService.changeStatus` skips the command when the status is unchanged. The account projection updates the
`accounts` read model, and auth's account projection disables the credential and revokes every session for the
statuses in `BLOCKED_ACCOUNT_STATUSES`, or re-enables it for `ACTIVE`. `GET /accounts/me` reads through a
per-request DataLoader that loads ids missing from the read model from the aggregate. Controllers dispatch
`AuditLogged` as a best-effort side effect.

Follows [ADR 0002](../../../adr/0002-event-sourcing-with-arque.md),
[ADR 0003](../../../adr/0003-auth-owns-credentials.md),
[ADR 0009](../../../adr/0009-services-communicate-through-async-events.md) and
[ADR 0010](../../../adr/0010-report-projection-and-audit-async-event.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Routes `GET`/`PATCH /accounts/me`, `PATCH /accounts/:id/status` | `apps/account/src/apps/app/controllers/account.controller.ts` | admin routes beside them are 004 |
| Input rules | `apps/account/src/apps/app/dto/account.dto.ts` (`UpdateProfileDto`, `ChangeStatusDto`) | `UpdateProfileDto` shared with 004 |
| Use cases | `apps/account/src/features/account/account.service.ts` (`updateProfile`, `changeStatus`, `findByIds`) | shared with 004 |
| Read with fallback | `apps/account/src/apps/app/dataloader.service.ts` | also `GET /accounts/:id` (004) |
| Aggregate rules | `apps/account/src/features/account/aggregates/account.aggregate.ts` | shared with 001 |
| Read model | `apps/account/src/apps/account-projection/handlers/member-account-profile-updated.handler.ts`, `member-account-status-changed.handler.ts` | — |
| Sign-in effect | `apps/auth/src/apps/account-projection/handlers/member-account-status-changed.handler.ts`, `AuthService.disableAccount` / `enableAccount` | — |
| Blocked statuses | `packages/common/src/types/account.ts` (`BLOCKED_ACCOUNT_STATUSES`) | shared |
| Web | `apps/web/src/routes/account.tsx`; status control in `apps/web/src/routes/backoffice.accounts.tsx` | accounts page shared with 004 |

## Data and events

- **Data:** no new collections or migrations. Writes profile fields and `status` in `accounts`, `status` in auth
  `credentials`, `revokedAt` in auth `sessions` (see [design.md](design.md#data-model)).
- **Domain events (Arque):** `MemberAccountProfileUpdated` (projected by account), `MemberAccountStatusChanged`
  (projected by account, auth and report).
- **Async events (Kafka):** `AuditLogged` with action `account.updated` or `account.status-changed` (report).

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Read model has no row yet | `GET /accounts/me` loads the account from the aggregate | Read-your-own-registration without waiting |
| Read model row is stale | `GET /accounts/me` returns the old values | `PATCH` replies with the new state from the aggregate; the web page uses that reply |
| Account broker or auth projection down or behind | The suspension does not block sign-in until it catches up | Events wait in the stream; handlers set absolute values, so a replay is safe |
| Event saved but not published | Sign-in effect waits for a replay | Dual write ([ADR 0002](../../../adr/0002-event-sourcing-with-arque.md)); fix in [012](../012-reliable-async-events/spec.md) |
| `AuditLogged` dispatch fails | Logged, change still `200` | Best effort; fix in [012](../012-reliable-async-events/spec.md) |
| Access token issued before the suspension | Keeps working in every service until it expires | 15-minute lifetime ([ADR 0004](../../../adr/0004-es256-jwt-with-jwks.md)) |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | partly: `apps/account/tests/app/get-accounts-me.spec.ts` checks id, email and username; `status` is not asserted |
| AC2 | not covered |
| AC3 | partly: `apps/account/src/features/account/aggregates/account.aggregate.spec.ts` checks `UpdateProfile` on a deleted account only; `ChangeStatus` on a deleted account and the HTTP answer are not tested |
| AC4 | `apps/account/tests/app/patch-accounts-status.spec.ts` |
| AC5 | partly: `apps/account/tests/app/patch-accounts-status.spec.ts` checks the reply status only; that no audit entry is added is not asserted |
| AC6 | `apps/account/tests/app/patch-accounts-status.spec.ts` (`403`) |
| AC7 | `apps/auth/tests/account-projection/account-projection.spec.ts` (`403 ACCOUNT_DISABLED`), `apps/auth/src/features/auth/auth.service.spec.ts` |
| AC8 | `apps/auth/tests/account-projection/account-projection.spec.ts` (refresh `401`) |
| AC9 | `apps/auth/tests/account-projection/account-projection.spec.ts` |
| AC10 | not covered |
| AC11 | `apps/account/tests/account-projection/account-projection.spec.ts` |
| AC12 | not covered |
| AC13 | not covered |
| AC14 | not covered (`tools/e2e/smoke.sh` has no status step) |

## Tasks

- [x] `UpdateProfile` and `ChangeStatus` commands, unchanged-status short cut
- [x] `GET`/`PATCH /accounts/me` with aggregate fallback, `PATCH /accounts/:id/status`
- [x] Account read-model handlers; auth disable/enable with session revocation
- [x] `AuditLogged` for profile and status changes
- [x] Web account page; status control on the backoffice accounts page
- [ ] Add test for AC1: `GET /accounts/me` right after registering returns the status too
- [ ] Add test for AC2: `PATCH /accounts/me` (partial update, unknown fields refused, audit with the member as actor)
- [ ] Add test for AC3: `ChangeStatus` on a deleted account, and `410 ACCOUNT_DELETED` over HTTP for both routes
- [ ] Add test for AC5: an unchanged status dispatches no `AuditLogged`
- [ ] Add test for AC10: a status change dispatches `AuditLogged` with the admin, status and reason
- [ ] Add test for AC12: the web account page saves the name and shows "Saved"
- [ ] Add test for AC13: the web account page sends a signed-out visitor to sign in
- [ ] Add test for AC14: the backoffice status control updates the row

## Risks and follow-ups

- A suspended member keeps API access, including `PATCH /accounts/me`, until their access token expires (up
  to 15 minutes). Fix: a shorter token lifetime, or a revocation check in `@exodus/auth-guard`.
- An empty profile update still stores an event and an audit entry. Fix: return the account unchanged when no
  field is sent.
- `PENDING` neither blocks nor restores sign-in: an account moved from suspended to pending stays blocked, one
  moved from active to pending can still sign in. Decide whether pending blocks sign-in.
- Admins can suspend themselves or the last admin ([backlog](../../backlog.md)).
- UI gap: `/account` has no phone number field, although the API accepts one.
- UI gap: `/account` has no loading or error view of its own (the router's defaults show).
- UI gap: "Saved" on `/account` is not announced to screen readers (no live region).
- UI gap: the backoffice status control sends no reason, so status changes from the web are audited
  without one.
- UI gap: a status change, suspend included, applies as soon as the select changes, with no confirmation or
  undo; a slip blocks the member's sign-in.
