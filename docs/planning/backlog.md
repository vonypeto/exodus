# Backlog: known gaps

Gaps found while building that are not planned as a feature yet. Take one, add it to a feature's spec
(as acceptance criteria) or start a new feature folder, and remove it here in the same change.

A gap that belongs to one feature lives in that feature's `plan.md` (Tasks or Risks and follow-ups), not
here; for example the UI gaps of [001](features/001-member-registration/plan.md#risks-and-follow-ups),
[004](features/004-backoffice-account-management/plan.md#risks-and-follow-ups) and
[005](features/005-reports-and-audit-log/plan.md#risks-and-follow-ups). This list keeps cross-cutting gaps
and gaps with no feature yet.

| Gap | Why it matters | Suggested fix |
|---|---|---|
| Web tokens in `sessionStorage` | Readable by any XSS on the web origin | Backend-for-frontend with an `httpOnly` refresh cookie; add a Content-Security-Policy |
| New projections see only events routed after they first start | Accounts created earlier are missing from auth credentials or report totals | A replay/backfill command per projection; until then deploy consumers before `account` |
| No email verification or password reset | Accounts are trusted on registration | Auth stories in a new feature |
| `strict` TypeScript is off workspace-wide | Legacy packages are not null-safe | Turn on `strict` per package, new packages first |
| Admins can suspend or delete themselves / the last admin ([003](features/003-account-profile-and-status/plan.md#risks-and-follow-ups), [004](features/004-backoffice-account-management/plan.md#risks-and-follow-ups)) | Lock-out | Reject self-changes and changes to the last admin |
| Screens cannot be reviewed in isolation, per state | Loading, empty, error and success states are only seen by running the services and making them happen | Split each screen into a presentational `*View` component fed by typed fixtures, and review each state on its own |
| CI does not check the pull request body | The "Data and indexes" and "Feature flags" sections can be dropped or left empty | A CI step that fails when either section is missing or empty ("None." is fine) |
| Architecture conventions are checked only in review | Rules such as "no Mongoose or Drizzle import outside `repositories/`" and "features never dispatch async events" are easy to miss | Tests or lint rules that fail on these imports |
| New lint-disable comments are not blocked | A disable comment turns a rule off without anyone noticing | A CI step that fails when a change adds a lint-disable comment without a reason |
| The router's slow-page screen ("Loading…", `PageLoading` in `components/route-states.tsx`) is a `role="status"` region that appears with its text ([design system](../ui/design-system.md#accessibility)) | Screen readers may not announce it | Use `LiveStatus` there, like the page loading messages |
| `@Idempotent` caches by method, route and key only (`packages/nestjs-infra/src/libs/idempotency.ts`) | Two callers who send the same idempotency key share one cached reply, so one can get the other's response | Add the caller's id (token `sub`) to the cache key |
| `createAsyncClient` (`packages/common/src/async-client.ts`) and `CatchError` (`packages/common/src/decorators.ts`) are exported but unused | Dead code that readers take for a pattern to follow | Delete them, or use them |
| A failed reservation release logs the reservation keys, which contain the email (`AccountService` in `apps/account/src/features/account/account.service.ts`) | Personal data in logs | Log the account id and key kinds, not the keys |
| The AI review workflow allows `Read` on any path (`.github/workflows/ai-review.yaml`), only when it is turned on | A prompt in a pull request could make the reviewer read and quote files outside `pr/` | Limit `Read` to `pr/**` (and `AGENTS.md`) |
