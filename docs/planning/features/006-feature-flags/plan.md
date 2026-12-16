# 006 — Feature flags: technical plan

- **Spec:** [spec.md](spec.md) · **Design:** [design.md](design.md) · **Updated:** 2026-12-16

## Approach

One env var, `FEATURE_FLAGS=a,b`. In containers nginx renders `/config.json` from it at start, and the web
app fetches that file before creating the router, so flags reach `beforeLoad` guards and the header through
the router context. Services can use `featureEnabled(config, flag)` from `@exodus/nestjs-infra`; none does
yet. No ADR: the
how-to is in the [frontend guide](../../../guides/frontend.md#feature-flags) and per-environment values in
[environments](../../../guides/environments.md).

## Where it lives

| Part | Location | Reused / new |
|---|---|---|
| `/config.json` from `FEATURE_FLAGS` | `apps/web/nginx/default.conf.template`; default `FEATURE_FLAGS=""` in `Dockerfile` | new |
| Dev flags | `apps/web/public/config.json` (Vite serves it; env is not read in dev) | new |
| Load and parse | `apps/web/src/lib/config.ts` (`loadConfig`, `parseFeatureFlags`), called in `apps/web/src/main.tsx` | new |
| Page guard | `apps/web/src/features/backoffice/require-admin.ts` (used by `routes/backoffice.*.tsx`) | new |
| Nav links | `apps/web/src/routes/__root.tsx` | new |
| Service helper | `packages/nestjs-infra/src/libs/config/feature-flags.config.ts` | new |
| Values | `.env.sample`, `docker-compose.yml` (web, default `admin-accounts,admin-reports`), `apps/web/helm/values.yaml` (`""`; `development` block on) | new |

## Data and events

- **Data:** none.
- **Domain events (Arque):** none.
- **Async events (Kafka):** none.

## Design

Diagrams (architecture, flows) and request/response contracts: [design.md](design.md).

## Failure modes

| What fails | What happens | Why that is acceptable / how it recovers |
|---|---|---|
| `/config.json` unreachable or not `200` | Every flag off; the app still loads (AC7) | Fails closed: hidden features stay hidden |
| `/config.json` is not valid JSON (a flag value with `"` or `\`) | `loadConfig` throws before render: blank page | Names are kebab-case; see risks |
| Flag changed in Helm or Compose | Takes effect when the web container restarts; `/config.json` is `no-store`, so the next page load sees it | Restart is part of a deploy |
| Typo in a flag name | That flag stays off | Exact match by design |

## Acceptance criteria → tests

| AC | Test |
|---|---|
| AC1 | partly: `apps/web/tests/lib.test.ts` ("feature flags: comma-separated, trimmed…") tests `parseFeatureFlags`; `loadConfig`, which the web app runs when it loads, is not tested |
| AC2 | partly: `apps/web/tests/lib.test.ts` ("feature flags: …unset means none") tests `parseFeatureFlags`; `loadConfig` is not tested |
| AC3 | not covered (`tools/e2e/smoke.sh` only checks that `/config.json` returns `200`) |
| AC4 | partly: `apps/web/tests/routes.test.tsx` ("backoffice guard: …admin with the flag allowed"), `apps/web/tests/backoffice.test.tsx` (the page opens with `admin-accounts` on); the nav link is not covered |
| AC5 | not covered |
| AC6 | `apps/web/tests/routes.test.tsx` ("backoffice guard: …member or flag off to /account…") |
| AC7 | not covered |
| AC8 | `packages/nestjs-infra/src/libs/config/feature-flags.config.spec.ts` |
| AC9 | `packages/nestjs-infra/src/libs/config/feature-flags.config.spec.ts` ("unset means off") |

## Tasks

- [x] `FEATURE_FLAGS` → `/config.json` in nginx; dev `public/config.json`
- [x] `loadConfig` / `parseFeatureFlags`, flags in the router context
- [x] `requireAdmin(context, flag)` and flag-aware nav links
- [x] `featureEnabled` helper with tests
- [x] Values for Compose and Helm (on in `development`)
- [ ] Add test for AC1 and AC2: `loadConfig` turns the fetched setting into flags, and none for an empty one
- [ ] Add test for AC3: `/config.json` content in the smoke test
- [ ] Add test for AC4: the nav shows the accounts link when `admin-accounts` is on
- [ ] Add test for AC5: the nav has no reports link when `admin-reports` is off
- [ ] Add test for AC7: `loadConfig` on a failed fetch gives no flags

## Risks and follow-ups

- **Flags hide pages, not APIs.** No service calls `featureEnabled` today: with `admin-accounts` or
  `admin-reports` off, the admin APIs still answer admins. Add a service-side check if a flag must also
  block the API.
- `FEATURE_FLAGS` is pasted into JSON unescaped: a quote or backslash makes `/config.json` invalid and the
  app loads blank. Keep names kebab-case. Fix: escape the value in nginx, or fall back to no flags when
  parsing fails.
- Remove a flag and its checks once the feature is on everywhere ([frontend guide](../../../guides/frontend.md#feature-flags)).
