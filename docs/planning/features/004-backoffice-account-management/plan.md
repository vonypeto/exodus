# 004 — Backoffice account management: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

Admin routes on the existing account controller reuse the aggregate's commands (update profile; delete is a
status change to `DELETED`) and the read model's keyset pagination
([ADR 0002](../../../adr/0002-event-sourcing-with-arque.md),
[ADR 0008](../../../adr/0008-generalized-filters-and-keyset-pagination.md)). The controller, which knows the
signed-in admin, sends `AuditLogged` after each real change
([ADR 0010](../../../adr/0010-report-projection-and-audit-async-event.md)). The predefined admin goes through
the same registration at startup, so auth's projection gives it sign-in
([ADR 0003](../../../adr/0003-auth-owns-credentials.md)). The pages are guarded by role and by the
`admin-accounts` flag ([006](../006-feature-flags/spec.md)) and patch the changed row from the response,
because the list is eventually consistent. Creating members is [001](../001-member-registration/plan.md);
status changes are [003](../003-account-profile-and-status/plan.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| Admin routes (list, read, edit, delete), audit dispatch | `apps/account/src/apps/app/controllers/account.controller.ts` | new routes on the existing controller |
| Request validation | `apps/account/src/apps/app/dto/account.dto.ts` (`UpdateProfileDto`, `ListAccountsQueryDto`) | new |
| Predefined admin | `apps/account/src/apps/app/admin-bootstrap.service.ts`, keys in `apps/account/src/libs/config.ts` | new |
| List, edit, no-op delete | `apps/account/src/features/account/account.service.ts` (`list`, `updateProfile`, `changeStatus`) | reused |
| Business rules (deleted is final) | `apps/account/src/features/account/aggregates/account.aggregate.ts` | reused |
| Accounts page | `apps/web/src/routes/backoffice.accounts.tsx` (API calls), `apps/web/src/features/backoffice/account-form.tsx` | new |
| Guard and nav | `apps/web/src/features/backoffice/require-admin.ts`, `apps/web/src/routes/__root.tsx`, `apps/web/src/routes/index.tsx` | new |
| Settings | `BOOTSTRAP_ADMIN_*` in `.env.sample`, `docker-compose.yml`, account chart secret ([environments](../../../guides/environments.md)) | new |

## Data and events

- **Data:** none new. Reads the account read model (`accounts`) and writes through the event store.
- **Domain events (Arque):** `MemberAccountProfileUpdated`, `MemberAccountStatusChanged` (deletion is a status
  change to `DELETED`); the predefined admin produces `MemberAccountCreated`.
- **Async events (Kafka):** `AuditLogged` → `report` (contract in
  [005 design](../005-reports-and-audit-log/design.md#contracts)). The predefined admin sends neither
  `AuditLogged` nor `AccountCreated`.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| Predefined admin's email or username taken | Logged, startup continues (AC2) | Normal on every restart after the first |
| Other error creating the predefined admin (event store down) | Startup fails | The pod restarts; a half-working service without its admin is worse |
| `AuditLogged` dispatch fails | Warning logged with event id, action and target; the change stands (AC13) | Best effort by design; complete audit needs an outbox ([012](../012-reliable-async-events/spec.md)) |
| Read model lags behind a change | The page shows the row from the response; a reload may briefly show the old row | Eventually consistent read model ([ADR 0002](../../../adr/0002-event-sourcing-with-arque.md)) |
| Admin acts on a deleted account | `410 ACCOUNT_DELETED`; the page disables those controls | Deleted is final ([003](../003-account-profile-and-status/spec.md) AC3) |
| Any request fails | The page shows the error message above the table | The admin retries |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | partly: `apps/account/tests/app/admin-bootstrap.spec.ts` checks username and role; sign-in: `tools/e2e/smoke.sh` (with `ADMIN_PASSWORD`); the active status and the email are not asserted |
| AC2 | partly: `apps/account/tests/app/admin-bootstrap.spec.ts` (second start: taken, no new account); that the existing account is unchanged is not asserted |
| AC3 | `apps/account/tests/app/admin-bootstrap.spec.ts` |
| AC4 | partly: `apps/account/tests/app/get-accounts.spec.ts` checks page sizes and `hasNextPage`; newest-first order, no repeats and the "Load more" button are not asserted |
| AC5 | `apps/account/tests/app/get-accounts.spec.ts` |
| AC6 | not covered |
| AC7 | `apps/account/tests/app/patch-delete-accounts-id.spec.ts` |
| AC8 | `apps/account/tests/app/patch-delete-accounts-id.spec.ts` |
| AC9 | not covered |
| AC10 | partly: `apps/account/tests/app/patch-delete-accounts-id.spec.ts` (status `DELETED` in the reply); that the account stays in the list is not asserted, and no test proves `DELETED` blocks sign-in ([003 plan](../003-account-profile-and-status/plan.md) AC7 tests `SUSPENDED` only) |
| AC11 | `apps/account/tests/app/patch-delete-accounts-id.spec.ts` |
| AC12 | `apps/account/tests/app/patch-delete-accounts-id.spec.ts` (edit, delete); end to end: `tools/e2e/smoke.sh` |
| AC13 | partly: `apps/account/tests/app/patch-delete-accounts-id.spec.ts` checks the `200`; that the reply shows the account as deleted is not asserted |
| AC14 | `apps/web/src/features/backoffice/require-admin.test.ts` ("a member: redirects to /account") |
| AC15 | `apps/account/tests/app/get-accounts.spec.ts`, `apps/account/tests/app/post-accounts.spec.ts`, `apps/account/tests/app/patch-accounts-status.spec.ts`, `apps/account/tests/app/patch-delete-accounts-id.spec.ts` (`403`) |
| AC16 | `apps/web/src/features/backoffice/require-admin.test.ts` ("signed out: redirects to /login") |

## Tasks

- [x] Admin routes: list, read, edit, soft delete
- [x] Deleting a deleted account returns `changed: false` and is not audited
- [x] `AuditLogged` dispatch, logged on failure
- [x] Predefined admin at startup from `BOOTSTRAP_ADMIN_*`
- [x] Accounts page: status filter, "Load more", create form, inline edit, status select, delete with confirmation
- [x] Guard and nav link behind `admin-accounts`
- [x] Integration tests for bootstrap, list, edit, delete
- [ ] Add test for AC1: the predefined admin is `ACTIVE` with the configured email
- [ ] Add test for AC2: after the second start, the existing account's fields and roles are unchanged
- [ ] Add test for AC4: newest-first order with no repeats, and the "Load more" button (page test)
- [ ] Add test for AC6: `?email=` case in `get-accounts.spec.ts`
- [ ] Add test for AC9: cancelling the delete confirmation changes nothing (page test)
- [ ] Add test for AC10: a deleted account is still listed by `GET /accounts`, and a `DELETED` status change
  blocks sign-in (auth account projection)
- [ ] Add test for AC13: with a failed audit, the delete reply shows status `DELETED`

## Risks and follow-ups

- `BOOTSTRAP_ADMIN_*` values skip the registration input rules; the predefined admin's creation is not audited
  and its password is never rotated. Fix: validate the values with the registration rules at startup and
  refuse to start; rotate through a normal admin password reset; audit the creation from the service.
- An admin can suspend or delete themselves or the last admin ([backlog](../../backlog.md)).
- The email filter scans the read model; fine for admin use, not for large public search
  ([repository filtering guide](../../../guides/repository-filtering-and-scaling.md)).
- UI gap: the accounts page has no email search and no phone number in the inline edit; both exist only in
  the admin API.
- UI gap: creating an account shows no success message, and a create error shows in the table's alert, not
  by the form.
- UI gap: after "Edit", "Save" or "Cancel" the pressed button disappears and focus is not moved.
- UI gap: the edit row does not save on Enter or cancel on Escape, Save has no pending label, and its inputs
  have no `maxLength`; make it a form with the profile form's rules.
- UI gap: the "New account" form has no `noValidate` (the browser checks the email first), zod's default
  email message and other username wording than `/register` (`features/backoffice/account-form.tsx`).
