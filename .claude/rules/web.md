---
paths:
  - "apps/web/**"
---

# Web app work (`apps/web`)

How-to: `docs/guides/frontend.md`. Screens: `docs/ui/design-system.md`.

- Read the design system before changing a screen. The screen passes its quality bar before merge, and the
  design system page is updated in the same change.
- Build from `src/components/ui` and `src/components/form-field.tsx`. A new component is copied in as the
  frontend guide's Components section says and uses only the tokens in `src/styles.css`.
- A page behind a feature flag checks it in `beforeLoad` and hides its nav link in `routes/__root.tsx`.
  Test it with the flag on and off. Flag names are kebab-case, because the value is written into
  `/config.json` unescaped and a `"` or `\` loads a blank app (`docs/planning/features/006-feature-flags/plan.md`).
- Never edit `src/route-tree.gen.ts`: the router plugin in `vite.config.ts` generates it from `src/routes/`.
- The UI is built against the API contract in the feature's `design.md`; if the contract is missing, add it
  there first. Build against the approved mockup in `docs/ui/features/NNN-name/` (`docs/ui/README.md`).
- Tests are Vitest files in `apps/web/tests/` (`*.test.ts`, `*.test.tsx`; render helpers in
  `tests/helpers/render-app.tsx`). Run `pnpm test:web`, because `pnpm test` (Jest) skips `apps/web`.
- Show errors with `errorMessage` (`src/lib/api.ts`) and statuses or actions with `src/lib/labels.ts`; each
  page has one `PageTitle`; loading messages use `LiveStatus`.
- Skills: `vercel-react-best-practices`, `frontend-design`, `shadcn`.
