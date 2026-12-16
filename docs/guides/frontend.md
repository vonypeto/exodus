# Frontend: the web app (`apps/web`)

A single-page app for members (sign in, register, own account) and the backoffice (accounts CRUD, reports).
It talks to the services' REST APIs with the auth service's JWTs. This guide is the how-to; screens,
navigation, components, patterns and accessibility are in the [design system](../ui/design-system.md).

## Stack

Versions are the ranges in the root `package.json` (there is no `apps/web/package.json`).

| Concern | Choice | Version |
|---|---|---|
| Build / dev server | Vite (`apps/web/vite.config.ts`) | `^8.4.4` |
| UI | React | `^19.3.1` |
| Routing | TanStack Router, file-based (`src/routes`, generated `src/route-tree.gen.ts`) | `^1.171.0` |
| Server state | TanStack Query | `^5.108.7` |
| Styling | Tailwind CSS (`@tailwindcss/vite`, theme in `src/styles.css`) | `^4.3.5` |
| Components | shadcn/ui-style, copied into `src/components/ui` (Radix, `class-variance-authority`, `lucide-react`) | — |
| Forms | react-hook-form + zod (`@hookform/resolvers`) | `^7.93.0` · `^4.6.7` |
| Tests | Vitest + Testing Library (jsdom) | `^5.1.2` · `^16.3.3` |
| Serving | nginx (`apps/web/nginx/default.conf.template`, Dockerfile target `web`, port 8080) | `nginx-unprivileged:stable-alpine` |

### Why this stack

Exodus exposes REST APIs behind JWTs, so a static SPA is enough: it needs no Node server, ships as one nginx image, and is cached
at the edge like any static site. TanStack Router gives typed routes, loaders and `beforeLoad` guards;
TanStack Start is the upgrade path if server rendering is ever needed.

## Layout

```
apps/web/
  index.html, vite.config.ts, tsconfig.json, project.json
  public/config.json            dev runtime config (feature flags)
  nginx/default.conf.template   production server: /api/* forwarding, /config.json, caching
  helm/                         chart (one Deployment, ConfigMap env, optional Ingress)
  src/
    main.tsx                    loads /config.json, creates the QueryClient and the router
    router.tsx                  createAppRouter: pending and error screens, focus after navigation,
                                session end → /login?ended=…
    routes/                     one file per route (login, register, account, backoffice.accounts, backoffice.reports);
                                the account and backoffice.* routes make their own API calls
    features/auth/              sign-in and register forms, auth-api.ts (auth API calls),
                                require-guest.ts (signed-in users leave /login and /register)
    features/backoffice/        account-form.tsx (create form), require-admin.ts (route guard)
    components/ui/              shadcn/ui components (button, input, select, label, card, badge, alert, table)
    components/                 form-field.tsx, page-title.tsx (h1 + tab title), live-status.tsx (announced
                                status text), route-states.tsx (not found, error, pending)
    lib/                        api.ts (fetch, refresh, errorMessage), session.ts (tokens), config.ts (flags),
                                labels.ts (status, action and field labels), profile.ts (profile update body),
                                types.ts
  tests/                        Vitest: lib, styles, routes, account, forms, backoffice (*.test.ts(x));
                                setup.ts; helpers/render-app.tsx (renderApp, signInAs, mockApi)
```

Every route, who can open it and where others are sent: [navigation map](../ui/design-system.md#navigation-map).
Backoffice routes call `requireAdmin(context, flag)` (`src/features/backoffice/require-admin.ts`) in `beforeLoad`.

## Run, test, build

| Command | What |
|---|---|
| `pnpm nx dev @exodus/web` | Vite dev server, http://localhost:3000, proxies `/api/auth` → `:3002`, `/api/account` → `:3001`, `/api/report` → `:3003` (override with `AUTH_URL`, `ACCOUNT_URL`, `REPORT_URL`) |
| `pnpm test:web` (`pnpm nx test @exodus/web`) | Vitest over `apps/web/tests`; not part of `pnpm test` (Jest ignores `apps/web`) |
| `pnpm typecheck` | includes `apps/web/tsconfig.json` |
| `pnpm nx build @exodus/web` | static files in `dist/web` |
| `pnpm nx docker:build @exodus/web` | nginx image `exodus/web:latest` (Dockerfile target `web`) |

In Docker Compose the `web` service (profile `services`, so `pnpm docker:up`) serves http://localhost:3000.
The services must be running for anything past the login page.

## Components

What is in `src/components` today, with variants and when to use each: [design system](../ui/design-system.md#components).

Add these when a screen needs them, not before:

| Need | shadcn component |
|---|---|
| Confirm a destructive action, modal forms | `dialog` (or `alert-dialog`) |
| Row actions, user menu | `dropdown-menu` |
| A searchable or custom-styled picker (the native `Select` in `ui/select.tsx` covers plain lists) | `select` or `combobox` |
| Success/error feedback after a mutation | `sonner` (toast) |
| Several views on one page | `tabs` |
| Loading placeholders | `skeleton` |
| Sorting, column visibility, row selection | data table (`table` + TanStack Table) |

There is no `components.json`: copy a component's source from ui.shadcn.com into `src/components/ui` and keep
the `@/lib/utils` `cn()` import, or add a `components.json` first if you want the shadcn CLI.

## Best practices

- **Server state lives only in TanStack Query.** Query keys name the resource and its parameters
  (`['accounts', status, email]`, `['reports', 'summary', days]`). After a change, put the server's response
  into the cache (`setQueryData` / `setQueriesData`), because the lists are projections and a refetch may
  still return the old row; a create puts the new account first in the loaded lists it matches. Invalidate
  the key prefix (`['accounts']`) only when the cache is known to be wrong (a `410` for an account deleted
  elsewhere). No copies of server data in `useState` or a global store.
- **Forms**: react-hook-form + a zod schema that mirrors the backend DTO (comment which one, e.g.
  `// Mirrors CreateMemberDto`). The services still validate; the schema is for fast feedback.
- **Route guards in `beforeLoad`** (redirect before rendering). Token claims decide only what the UI shows;
  every service verifies the token on each request.
- **One origin.** The browser calls `/api/<service>/...` on the web origin; Vite (dev) and nginx (prod) forward
  to the services, so there is no CORS to configure.
- **Runtime config.** Read environment-specific values from `/config.json` (written by nginx from env vars),
  never from build-time `import.meta.env`: one image runs in every environment.
- **Code splitting** is automatic per route (`autoCodeSplitting` in the router plugin). Keep heavy libraries
  inside the route that needs them.
- **UI and accessibility**: follow the [design system](../ui/design-system.md) ([patterns](../ui/design-system.md#patterns),
  [accessibility](../ui/design-system.md#accessibility)) and pass its quality bar.
- **No secrets in the bundle.** Everything in `dist/web` is public.
- **Errors in plain words.** Show `errorMessage(error)` (`src/lib/api.ts`), never `error.message`: it maps
  error codes and statuses to sentences. Add a code there when a new one reaches the UI.
- **Labels, not values.** Show statuses, audit actions and field names through `src/lib/labels.ts`.
- **Token storage trade-off.** Tokens are in `sessionStorage` (`src/lib/session.ts`): they survive a reload, not
  a closed tab, and any XSS can read them. `src/lib/api.ts` refreshes once on a `401` (single flight, because
  reusing a refresh token revokes the session). A refused refresh ends the session (`onSessionEnded`, reason
  `expired` or `disabled`); a network failure, server error or `429` keeps it. For higher assurance, add a
  backend-for-frontend that keeps the refresh token in an `httpOnly` cookie.

## Feature flags

One comma-separated env var, `FEATURE_FLAGS=a,b`. Unset means every flag is off. Today only the web app reads
it: flags hide pages and nav links, they do not protect APIs (an admin can still call an API whose page is
off). Keep names kebab-case: the value is written into `/config.json` unescaped, so a `"` or `\` breaks the
app ([006 plan](../planning/features/006-feature-flags/plan.md#risks-and-follow-ups)).

| Where | How |
|---|---|
| Web | nginx writes `/config.json` from `FEATURE_FLAGS`; `loadConfig()` / `parseFeatureFlags()` (`src/lib/config.ts`) read it at startup and pass `config.featureFlags` in the router context. Dev reads `public/config.json`. |
| Services | `featureEnabled(config, 'flag')` from `@exodus/nestjs-infra` (`packages/nestjs-infra/src/libs/config/feature-flags.config.ts`) exists, but nothing calls it yet; set `FEATURE_FLAGS` on a service only once it does |
| Compose | `FEATURE_FLAGS` from `.env` on the `web` service, default `admin-accounts,admin-reports` |
| Helm | `env.FEATURE_FLAGS` in `apps/web/helm/values.yaml` (on in `development`, off elsewhere) |

Current flags: `admin-accounts` (backoffice accounts page), `admin-reports` (reports page).

Add a flag: pick a kebab-case name; check it in the route's `beforeLoad` (and hide its nav link in
`routes/__root.tsx`) and/or with `featureEnabled` in the service; add it to `public/config.json` for dev and to
the environment's values; remove the flag and its checks once the feature is on everywhere.

## Agent skills for frontend work

Installed with skills.sh and pinned in `skills-lock.json` ([ai-agents.md](ai-agents.md)):

| Skill | Use for |
|---|---|
| `vercel-react-best-practices` | Writing or reviewing React code: re-renders, data fetching, bundle size (ignore its Next.js-only rules) |
| `frontend-design` | Visual direction for a new screen or a restyle |
| `shadcn` | Adding, composing or fixing shadcn/ui components |
