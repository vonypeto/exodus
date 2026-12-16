# Handover — Web app, report service, backoffice (2026-12-16)

- **Branch:** `<branch>` · **Author:** Claude (agent) · **Status:** ready for review

## Summary

Exodus now has a web app (`apps/web`) for members and a backoffice for admins (accounts CRUD, reports), a
report service (`apps/report`) with its own read model and an audit log, feature flags shared by the web app
and the services, and a predefined backoffice admin created on startup.

## What changed

| Area | Change | Paths |
|---|---|---|
| Web app | Vite + React SPA, TanStack Router (file routes) + Query, Tailwind 4, shadcn/ui components, react-hook-form + zod, Vitest; routes `/login`, `/register`, `/account`, `/backoffice/accounts`, `/backoffice/reports` | `apps/web` |
| Serving | nginx image (Dockerfile target `web`, port 8080) forwards `/api/{auth,account,report}`, serves `/config.json` from `FEATURE_FLAGS`; Helm chart; Compose `web` on http://localhost:3000 | `apps/web/nginx`, `apps/web/helm`, `Dockerfile`, `docker-compose.yml` |
| Feature flags | `FEATURE_FLAGS=a,b`; `featureEnabled()` for services, `loadConfig()` for the web app; flags `admin-accounts`, `admin-reports` | `packages/nestjs-infra/src/libs/config/feature-flags.config.ts`, `apps/web/src/lib/config.ts` |
| Report service | Modes `app` (`/reports/accounts/summary`, `/reports/audit`), `projection --projections account` (`report_accounts`), `asyncevent` (`audit_logs`); Mongo active, Postgres commented | `apps/report`, `apps/migration/migrations/*/1797420000-create-report-*.ts` |
| Audit | Account controller dispatches `AuditLogged` to `[AsyncEventContexts.Report]` after every change; failed dispatch logged | `apps/account/src/apps/app/controllers/account.controller.ts`, `packages/common/src/types/async-event/audit.ts` |
| Account routes | `PATCH /accounts/:id` (admin profile edit), `DELETE /accounts/:id` (soft delete → `DELETED`) | `apps/account` |
| Admin bootstrap | Creates the admin from `BOOTSTRAP_ADMIN_*` on startup through normal registration | `apps/account/src/apps/app/admin-bootstrap.service.ts` |
| Smoke test | Admin login, CRUD, audit entries, summary, report through the web origin (`ADMIN_PASSWORD`, `REPORT_URL`, `WEB_URL`) | `tools/e2e/smoke.sh`, `deploy/k8s/test/deploy.sh` |
| Agent skills | `vercel-react-best-practices`, `frontend-design`, `shadcn` (skills.sh, pinned) | `.claude/skills/`, `skills-lock.json` |
| Docs | Frontend guide, ADR 0010, API, getting started, architecture, environments, troubleshooting | `docs/` |

## How to run

```bash
pnpm infra:up && pnpm migrate
# set BOOTSTRAP_ADMIN_PASSWORD in .env, then:
pnpm nx run-many -t dev dev:projection dev:asyncevent -p @exodus/auth @exodus/account @exodus/report
pnpm nx dev @exodus/web                    # http://localhost:3000, sign in as `admin`
# or everything in containers:
pnpm docker:up                             # web on http://localhost:3000
ADMIN_PASSWORD=… REPORT_URL=http://localhost:3003 WEB_URL=http://localhost:3000 pnpm test:e2e
pnpm nx test @exodus/web                   # web tests (Vitest); not part of `pnpm test`
```

Verification (2026-12-16): typecheck and lint clean; Jest 181 passed, 27 skipped (retries off); web 12/12;
all bundles build; Helm lint for every chart in every environment. On the test server: Docker Compose (15
containers healthy) and a clean k3s namespace both pass the full smoke test (services, backoffice CRUD, audit
log, report totals, web origin); no secrets in any log. The k3s run before the 30s stream-cache fix showed
report totals of 0 (the bug the fix addresses).

## Decisions

- [ADR 0010](../adr/0010-report-projection-and-audit-async-event.md) — projection for the report read model,
  async event for the audit log.
- Vite + TanStack Router instead of Opexa's Next.js: REST + JWT services need no SSR; one static nginx image
  ([frontend.md](../guides/frontend.md)).

## Known issues and risks

- No rate limit on `POST /accounts/register` (login is throttled, registration is not).
- Tokens in `sessionStorage`: readable by any XSS. Upgrade: backend-for-frontend with an `httpOnly` refresh cookie.
- No per-request HTTP access logs in the services.
- Admin bootstrap only creates the admin: it never rotates or resets the password, and changing
  `BOOTSTRAP_ADMIN_PASSWORD` later has no effect.
- The bootstrap admin is created through the service, not the controller, so it gets no `AccountCreated` or
  `AuditLogged` event.
- The audit log is best-effort: a failed `AuditLogged` dispatch is only logged (ADR 0010).
- `featureEnabled()` is ready for services but no backend route uses a flag yet (both flags gate web pages).

## Next steps

1. Rate-limit registration (per IP, Redis, like the login throttler).
2. Decide on token storage for production (keep `sessionStorage` or add a BFF).
3. Add the shadcn components listed in the frontend guide when screens need them (dialog for delete
   confirmation first).

## Environment notes

- New env vars: `REPORT_MONGODB_URI` / `REPORT_POSTGRES_URI`, `FEATURE_FLAGS`, `BOOTSTRAP_ADMIN_EMAIL`,
  `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD` (secret).
- Run migrations `1797420000-create-report-*` (Mongo and, when active, Postgres).
- New Kafka topic `async-event-report`; new projection stream for `report.projection.account`.
- Start `report-projection` before relying on report totals: it receives only events routed after it first
  registers its stream.
