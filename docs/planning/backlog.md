# Backlog: known gaps

Gaps found while building that are not planned as a feature yet. Take one, add it to a feature's spec
(as acceptance criteria) or start a new feature folder, and remove it here in the same change.

A gap that belongs to one feature lives in that feature's `plan.md` (Tasks or Risks and follow-ups), not
here; for example the UI gaps of [001](features/001-member-registration/plan.md#risks-and-follow-ups) to
[005](features/005-reports-and-audit-log/plan.md#risks-and-follow-ups). This list keeps cross-cutting gaps
and gaps with no feature yet.

| Gap | Why it matters | Suggested fix |
|---|---|---|
| Web tokens in `sessionStorage` | Readable by any XSS on the web origin | Backend-for-frontend with an `httpOnly` refresh cookie; add a Content-Security-Policy |
| New projections see only events routed after they first start | Accounts created earlier are missing from auth credentials or report totals | A replay/backfill command per projection; until then deploy consumers before `account` |
| No email verification or password reset | Accounts are trusted on registration | Auth stories in a new feature |
| `strict` TypeScript is off workspace-wide | Legacy packages are not null-safe | Turn on `strict` per package, new packages first |
| Admins can suspend or delete themselves / the last admin ([003](features/003-account-profile-and-status/plan.md#risks-and-follow-ups), [004](features/004-backoffice-account-management/plan.md#risks-and-follow-ups)) | Lock-out | Reject self-changes and changes to the last admin |
| The web app does not know the `PENDING` status ([003](features/003-account-profile-and-status/design.md#ui), [004](features/004-backoffice-account-management/design.md#ui), [005](features/005-reports-and-audit-log/design.md#ui)) | The accounts filter cannot show pending accounts, a pending row's status select shows `ACTIVE`, and the report's status cards do not add up to the total | Add `PENDING` to the status lists in `routes/backoffice.accounts.tsx` and `routes/backoffice.reports.tsx` |
| `Alert` text contrast is 4.43:1 (4.07:1 on the page background) ([design system](../ui/design-system.md#accessibility)) | Error text is below the WCAG AA 4.5:1 minimum | Darker text or a stronger tint in `components/ui/alert.tsx` |
| Input and outline button borders are 1.27:1 against white ([design system](../ui/design-system.md#accessibility)) | Field edges are hard to see; WCAG needs 3:1 for UI boundaries | Darker `--color-input` in `styles.css` |
| No `h1` on any page and the tab title is always "Exodus" ([design system](../ui/design-system.md#accessibility)) | Screen reader users cannot tell pages apart by heading or title | An `h1` per page and a document title set per route |
| Focus is not moved on route change ([design system](../ui/design-system.md#interaction-rules)) | Keyboard and screen reader users stay at the old position after navigation | Move focus to the page heading on navigation |
| "Loading…" is not announced ([design system](../ui/design-system.md#accessibility)) | Screen reader users do not hear that a list is loading (accounts table, "Load more") | `role="status"` on loading messages |
| No not-found page ([design system](../ui/design-system.md#navigation-map)) | Unknown URLs show a bare "Not Found" line | `notFoundComponent` on the root route (`routes/__root.tsx`) with a link home |
| Server error messages are shown as sent ([design system](../ui/design-system.md#writing)) | Lowercase, technical text such as "invalid credentials" | Map error codes to user-facing messages in the web app (`lib/api.ts`) |
| Raw status values and internal terms on screen ([design system](../ui/design-system.md#writing)) | `ACTIVE` and `account.deleted` mean little to admins, the audit action `account.deleted` shows as a warning badge, and "MongoDB $facet" names an internal | Readable labels per status and action; plain descriptions; a `destructive` badge for deletions |
| Header nav does not wrap on narrow screens ([design system](../ui/design-system.md#responsive)) | With every admin link it may overflow small phones (unverified) | Allow wrap or add a menu below `sm` in `routes/__root.tsx` |
| Native selects are styled inline in three places with different heights ([design system](../ui/design-system.md#components)) | Inconsistent look and no shared focus ring | Add the shadcn `select` or a shared `NativeSelect` component |
| Screens cannot be reviewed in isolation, per state | Loading, empty, error and success states are only seen by running the services and making them happen | Split each screen into a presentational `*View` component fed by typed fixtures, and review each state on its own |
| CI does not check the pull request body | The "Data and indexes" and "Feature flags" sections can be dropped or left empty | A CI step that fails when either section is missing or empty ("None." is fine) |
| Architecture conventions are checked only in review | Rules such as "no Mongoose or Drizzle import outside `repositories/`" and "features never dispatch async events" are easy to miss | Tests or lint rules that fail on these imports |
| New lint-disable comments are not blocked | A disable comment turns a rule off without anyone noticing | A CI step that fails when a change adds a lint-disable comment without a reason |
