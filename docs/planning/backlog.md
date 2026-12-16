# Backlog: known gaps

Gaps found while building that are not in an epic story yet. Take one, turn it into a story (with
acceptance criteria) in the right epic, and remove it here in the same change.

| Gap | Why it matters | Suggested fix |
|---|---|---|
| No rate limit on `POST /accounts/register` | Login is throttled, registration is not: account spam | Per-IP limit in Redis, like auth's login throttler |
| Web tokens in `sessionStorage` | Readable by any XSS on the web origin | Backend-for-frontend with an `httpOnly` refresh cookie; add a Content-Security-Policy |
| No per-request HTTP logs | Request traffic leaves no trace below warnings | One structured line per request (method, route, status, duration, request id; no bodies or tokens) |
| Audit log and `AccountCreated` are best effort | A failed dispatch is only logged ([ADR 0010](../adr/0010-report-projection-and-audit-async-event.md)) | Transactional outbox (EPIC-005 story 005.4) |
| Event store → Kafka is a dual write | An event can be stored but not published ([ADR 0002](../adr/0002-event-sourcing-with-arque.md)) | Outbox / change-stream publisher (005.4) |
| New projections see only events routed after they first start | Accounts created earlier are missing from auth credentials or report totals | A replay/backfill command per projection; until then deploy consumers before `account` |
| Backoffice admin bootstrap only creates | It never rotates the password and its creation is not audited | Rotate through a normal admin password reset; audit from the service |
| No email verification or password reset | Accounts are trusted on registration | Auth stories in a new epic |
| `strict` TypeScript is off workspace-wide | Legacy packages are not null-safe | Turn on `strict` per package, new packages first |
| Admins can suspend or delete themselves / the last admin | Lock-out | Reject self-changes and changes to the last admin |
