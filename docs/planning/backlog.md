# Backlog: known gaps

Gaps found while building that are not planned as a feature yet. Take one, add it to a feature's spec
(as acceptance criteria) or start a new feature folder, and remove it here in the same change.

| Gap | Why it matters | Suggested fix |
|---|---|---|
| No rate limit on `POST /accounts/register` | Login is throttled, registration is not: account spam | Per-IP limit in Redis, like auth's login throttler |
| Web tokens in `sessionStorage` | Readable by any XSS on the web origin | Backend-for-frontend with an `httpOnly` refresh cookie; add a Content-Security-Policy |
| New projections see only events routed after they first start | Accounts created earlier are missing from auth credentials or report totals | A replay/backfill command per projection; until then deploy consumers before `account` |
| Backoffice admin bootstrap only creates ([004](features/004-backoffice-account-management/spec.md)) | It never rotates the password and its creation is not audited | Rotate through a normal admin password reset; audit from the service |
| `BOOTSTRAP_ADMIN_*` skip the registration input rules ([004](features/004-backoffice-account-management/spec.md)) | A short password or odd username is accepted for the most powerful account | Validate the values with the registration rules at startup and refuse to start |
| No email verification or password reset | Accounts are trusted on registration | Auth stories in a new epic |
| `strict` TypeScript is off workspace-wide | Legacy packages are not null-safe | Turn on `strict` per package, new packages first |
| Admins can suspend or delete themselves / the last admin | Lock-out | Reject self-changes and changes to the last admin |
| `FEATURE_FLAGS` is written into `/config.json` unescaped ([006](features/006-feature-flags/spec.md)) | A `"` or `\` in the value makes the file invalid JSON and the web app loads blank | Escape the value in nginx, or fall back to no flags when parsing fails |
| Login throttle is per identifier only ([002](features/002-sign-in-and-sessions/spec.md)) | An account's email and username each get 5 tries per 15 minutes; one IP can try many accounts | Count failures per account and add a per-IP limit |
| Refresh race can leave a session alive ([002](features/002-sign-in-and-sessions/spec.md)) | If the winning refresh stores its new session after the loser revoked the family, that session stays valid | Check the family is not revoked after inserting the new session, or revoke sessions created later |
| An empty profile update is stored ([003](features/003-account-profile-and-status/spec.md)) | It adds an event and an audit entry with no changes | Return the account unchanged when no field is sent |
| `PENDING` has no effect on sign-in ([003](features/003-account-profile-and-status/spec.md)) | An account moved from suspended to pending stays blocked; one moved from active to pending can still sign in | Decide whether pending blocks sign-in and add it to the blocked statuses or the enabled ones |
| Suspended members keep API access until their access token expires ([003](features/003-account-profile-and-status/spec.md)) | Up to 15 minutes of access, including profile changes, after a suspension | Shorter token lifetime, or a revocation check in `@exodus/auth-guard` |
| Reservations are never released ([001](features/001-member-registration/spec.md) FR-4) | A deleted account's email and username can never be used again | Revisit if users need to re-register: release the keys on delete |
| Admin can create an account with no roles ([001](features/001-member-registration/spec.md) FR-2) | An empty `roles` list is accepted and the account has no role at all | Reject an empty `roles` list |
