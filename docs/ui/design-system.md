# Web app design system (`apps/web`)

Reference for every screen: how it looks today, the rules it follows, the known gaps. Read it before changing a
screen and pass the [quality bar](#quality-bar) before merge. Stack, commands, adding a component, feature
flags: [frontend guide](../guides/frontend.md). Change this page in the same pull request as the code.

## Product context

- **Visitors** see only `/login` and `/register`.
- **Members** register, sign in and edit their own first and last name on `/account`; they see their email
  and account status.
- **Admins** (role `ADMIN`) work in the backoffice: create accounts, edit names, change status, delete
  (soft delete, status `DELETED`) on `/backoffice/accounts`; totals by status, registrations per day and the
  audit log on `/backoffice/reports`. Each backoffice page is behind a feature flag. Admins can also open `/account`.

Two modes: **member self-service** (one narrow card per page) and **backoffice** (full-width stacked cards
with tables).

## Principles

1. **The server is the source of truth.** After a change the UI shows what the server returned (cached
   response or refetch), never a local guess.
2. **Guard before render.** Redirects run in `beforeLoad`; nav links a user cannot open are hidden.
3. **One primary action per form.** One `default` button; the rest are `outline` or `ghost`.
4. **Destructive actions confirm and are final.** Delete asks first; a deleted row is locked.
5. **Errors show where they happen.** Field errors under the field, server errors in an `Alert` above
   the form or table.
6. **No double submits.** Buttons are disabled while their request runs and say what is happening.
   Exceptions today: the edit row's Save, Delete and the status select are only disabled, and while one
   delete or status change runs, every row's Delete or status select is disabled.

## Aesthetic direction

Functional, calm, compact: white cards on a light grey page, one blue accent, red only for errors and
Delete, the system font at 14px. Avoid decoration (images, gradients, extra accent colours, heavy
shadows, animation); prefer a dense table to a grid of big cards.

## Navigation map

Solid arrows: links and redirects after an action. Dashed arrows: guard redirects (`beforeLoad`).

```mermaid
flowchart TD
    Open(["Open the app or click Exodus"]) --> Root{"/ (redirect only)"}
    Root -->|visitor| Login["/login<br/>Sign in"]
    Root -->|member| Account["/account<br/>Own account"]
    Root -->|admin| BA["/backoffice/accounts<br/>Accounts"]
    Login -->|"Create one"| Register["/register<br/>Create an account"]
    Register -->|"Sign in"| Login
    Login -->|"signed in"| Root
    Register -->|"registered and signed in"| Account
    Account -.->|visitor| Login
    BA -.->|visitor| Login
    BA -.->|"member, or flag admin-accounts off"| Account
    BR["/backoffice/reports<br/>Reports"] -.->|visitor| Login
    BR -.->|"member, or flag admin-reports off"| Account
    Header["Header links"] -->|"Account (signed in)"| Account
    Header -->|"Backoffice (admin and admin-accounts)"| BA
    Header -->|"Reports (admin and admin-reports)"| BR
    Header -->|"Sign in, or Sign out"| Login
```

| Route | Screen | Who can open it | Where others are sent |
|---|---|---|---|
| `/` | none (redirect) | everyone | visitor → `/login`; admin → `/backoffice/accounts`; member → `/account` |
| `/login` | Sign in | everyone (signed-in users too) | — |
| `/register` | Create an account | everyone (signed-in users too) | — |
| `/account` | Own account | anyone with a session | visitor → `/login` |
| `/backoffice/accounts` | New account + Accounts table | admin, flag `admin-accounts` on | visitor → `/login`; member or flag off → `/account` |
| `/backoffice/reports` | Stats, Registrations per day, Audit log | admin, flag `admin-reports` on | visitor → `/login`; member or flag off → `/account` |
| anything else | router's bare "Not Found" line | everyone | — |

Guards: `routes/index.tsx`, `routes/account.tsx`, `features/backoffice/require-admin.ts`. Roles come from
the access token claims (`lib/session.ts`) and only decide what the UI shows; the services check every request.

## Layout

The shell (`routes/__root.tsx`): a white header with a bottom border, then `<main>`. Header and main share
one centred column, `max-w-5xl` (64rem) with `px-4`; the header row is `py-3 text-sm gap-4`, main is
`py-8`. The page background is `muted`.

```text
┌──────────────────────────────────────────────────────────────┐
│ Exodus  Account  Backoffice  Reports                Sign out │ header (links by role/flag)
├──────────────────────────────────────────────────────────────┤
│                 page background: muted grey                  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ Card title (h2)                         [filter select]│  │
│  │ Card description                                       │  │
│  │ [Alert, when there is an error]                        │  │
│  │ content: form, table or list                           │  │
│  │                      [ Load more ]                     │  │
│  └────────────────────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ next card (space-y-6 between cards)                    │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

Page shapes: `/login` and `/register` are one centred card (`mx-auto max-w-sm`); `/account` is one card
`max-w-lg` (left-aligned); backoffice pages stack full-width cards (`space-y-6`), reports first shows a row of
five stat cards.

## Visual language

Colour tokens (`src/styles.css`, `@theme`; hex is the computed sRGB value):

| Token | Value | Hex | Use |
|---|---|---|---|
| `background` | `oklch(1 0 0)` | `#ffffff` | header, inputs, selects, outline buttons |
| `foreground` | `oklch(0.21 0.01 260)` | `#16181d` | body text |
| `card` | `oklch(1 0 0)` | `#ffffff` | cards |
| `muted` | `oklch(0.97 0.005 260)` | `#f3f5f9` | page background, ghost and outline button hover |
| `muted-foreground` | `oklch(0.55 0.02 260)` | `#6b727e` | descriptions, inactive nav links, table headers, loading and empty text |
| `border` | `oklch(0.92 0.01 260)` | `#e1e5eb` | every border (base layer), card and table lines |
| `input` | `oklch(0.92 0.01 260)` | `#e1e5eb` | input and outline button borders |
| `ring` | `oklch(0.55 0.15 265)` | `#466cc8` | focus ring on buttons and inputs |
| `primary` | `oklch(0.45 0.18 265)` | `#2249b7` | primary button, text links, default badge, chart bars |
| `primary-foreground` | `oklch(0.99 0 0)` | `#fcfcfc` | text on primary |
| `destructive` | `oklch(0.58 0.22 27)` | `#df2225` | Delete button (white text), alerts, field errors, invalid input border |

Outside the tokens: success badge `emerald-700` on `emerald-500/10`, warning badge `amber-700` on
`amber-500/10`, Delete button text `white`. **Dark mode: no** (no dark tokens, no `dark:` classes).

**Typography:** Tailwind's default sans stack (system UI), `antialiased`. `text-sm` (14px) for nav, controls,
tables and descriptions; `text-xs` (12px) for badges, field errors, stat labels and mono cells; card titles
`text-lg font-semibold` (`h2`); stat values `text-2xl font-semibold`; `font-medium` for buttons, labels and
table headers; `font-mono` for ids and JSON; `tabular-nums` for numbers and dates.

**Spacing** (Tailwind 0.25rem scale): card `p-6` (stats `p-4`), card header `mb-4 space-y-1`, cards
`space-y-6`, form fields `space-y-4` (backoffice create form `gap-3`), label to input `space-y-1.5`, table
cells `px-3 py-2` with `h-10` headers. **Radius:** `rounded-md` (0.375rem) for buttons, inputs, selects,
badges, alerts; `rounded-xl` (0.75rem) for cards; `rounded-full` for chart bars. **Shadow:** `shadow-sm` on
cards and inputs only.

## Components

In `src/components/` (shadcn/ui style, copied in, styled with the tokens above):

| Component | Variants and sizes | When to use |
|---|---|---|
| `Button` (`ui/button.tsx`) | `variant`: `default`, `outline`, `ghost`, `destructive`; `size`: `default` (h-9), `sm` (h-8), `lg` (h-10); `asChild` | `default` for the one primary action, `outline` for secondary (Edit, Load more), `ghost` for low emphasis (Sign out, Cancel), `destructive` for Delete. `lg` and `asChild` are unused today |
| `Input` (`ui/input.tsx`) | none; `aria-invalid` turns the border `destructive` | text entry; inside a form use `FormField`, inline (table edit row) give it an `aria-label` |
| `Label` (`ui/label.tsx`) | none (Radix label) | always paired with an input |
| `FormField` (`form-field.tsx`) | props `id`, `label`, `error` | every form field: label, input, error line, wired with `aria-describedby` |
| `Card`, `CardHeader`, `CardTitle` (`h2`), `CardDescription` (`ui/card.tsx`) | none | every page section |
| `Badge` (`ui/badge.tsx`) | `default`, `success`, `warning`, `destructive` | account status and audit action; `destructive` is unused today |
| `Alert` (`ui/alert.tsx`) | none (error style only), `role="alert"` | a server or page error |
| `Table`, `TableHead`, `TableCell` (`ui/table.tsx`) | none; wraps the table in `overflow-x-auto` | lists; `thead`, `tbody` and `tr` are plain elements |

Status and period pickers are native `<select>` elements styled inline (`h-9` or `h-8 rounded-md border
bg-background px-2 text-sm`), not a component. To add a component, copy it in as shadcn does
([frontend guide](../guides/frontend.md#components)), use only the tokens above, then add a row here.

## Patterns

**Forms**

- Label above each input (`FormField`); one column, except the backoffice create form (four columns from `sm`).
- Validation: react-hook-form + zod, default timing: errors appear on first submit, then update as you type.
  `/login` and `/register` set `noValidate`; the backoffice create form does not, so the browser checks the
  email first. The `/account` profile form has no client schema (only `maxLength={100}`); the server validates.
- Errors: field errors under the field (`text-xs text-destructive`); server errors in an `Alert` at the top
  of the form (login, register, account) or of the Accounts card (all `/backoffice/accounts` errors, create
  included); on reports, one `Alert` at the top of the page.
- Submit: the button is disabled while pending and shows a pending label (`Signing in…`, `Creating account…`,
  `Saving…`, `Creating…`). The edit row's Save, Delete and the status select are only disabled (no pending
  label); one pending delete disables every row's Delete, one pending status change every status select.
- After success: sign in → `/` (then by role); register → `/account`; profile → "Saved" next to the button;
  backoffice create → the form resets and the list refetches.

**Tables and lists**

- Cursor pages of 20. A centred `outline` "Load more" button under the table, "Loading…" while fetching,
  hidden when there is no next page. No page numbers, no sorting.
- Filters are a native select in the card header: "All statuses" plus every status except `PENDING`
  (accounts), "Last 7/30/90 days" (reports). Changing a filter starts the list again from the first page.
  The web app omits `PENDING` everywhere: a pending row's status select shows `ACTIVE`, and the report has no
  pending card ([backlog](../planning/backlog.md)).
- Row actions sit in a right-aligned Actions column: Edit (`outline sm`), Delete (`destructive sm`), and an
  inline status select. Edit turns the row into two inputs with Save and Cancel. A missing name shows "—".

**Feedback states (today)**

| State | What the user sees |
|---|---|
| Loading | accounts table: one "Loading…" row; Load more: "Loading…"; stats: "—"; `/account`, registrations, audit log: nothing until data arrives |
| Empty | "No accounts." row; "No registrations in this period."; audit log: headers only |
| Error | `Alert` with the server message as sent; a failed `/account` load: the router's default "Something went wrong!" |
| Success | "Saved" (profile); elsewhere the new data simply appears (row replaced, list refetched, navigation). No toasts |

**Destructive actions:** Delete opens `window.confirm("Delete <username>? They can no longer sign in.")`.
A `DELETED` row has Edit, Delete and its status select disabled, and `DELETED` is never offered as a status
choice. Status changes (including to `SUSPENDED`) apply as soon as the select changes, with no confirmation.

**Access and redirects:** see the [navigation map](#navigation-map). Nav links follow role and flag; a
guard redirects without showing the page. Signed-in users who open `/login` or `/register` see the form.

**Sessions:** tokens live in `sessionStorage`: a reload keeps you signed in, closing the tab signs you out.
On a `401` the app refreshes the token once and retries, unseen. If the refresh fails, the session is
cleared and that request's error shows (an `Alert`, or the default error screen on `/account`); you stay on
the page and the header keeps "Sign out" until the next navigation, whose guard sends you to `/login`.
Sign out calls the auth service, clears all cached data and goes to `/login`.

## Interaction rules

- **Saving is explicit.** Forms save on submit or Save; nothing autosaves. Exception: the status select
  saves on change.
- **Unsaved changes** are not tracked: leaving the page, Cancel, or Edit on another row drops the edits
  without a warning.
- **Confirmation** only for Delete (native confirm dialog).
- **After a mutation:** the profile and row edits (name, status, delete) put the server's response into the
  cache (the accounts list is a projection and may lag); create refetches the list (`['accounts']`); sign out
  clears the whole cache.
- **Focus** is not managed: it stays where it was, is not moved on route change, and is lost when the Edit
  or Cancel button unmounts. One exception: a failed submit of a react-hook-form form (sign in, register,
  backoffice create) moves focus to the first invalid field (the library's default). Errors are announced
  by `role="alert"`.

## Motion

Only `transition-colors` on `Button` (hover and focus colour). No animations, page transitions or
skeletons. Keep it that way; any new motion must be short and respect `prefers-reduced-motion`.

## Accessibility

Target: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA.

What the code does today:

- `lang="en"`; landmarks `header`, `nav`, `main`; the active nav link gets `aria-current="page"` (TanStack
  `Link`) and darker text.
- Every form input has a `<label htmlFor>` (`FormField`); selects and inline inputs have an `aria-label`.
- Field errors set `aria-invalid` and `aria-describedby`; `Alert` has `role="alert"`.
- Buttons and inputs show a `focus-visible` 2px `ring`; links and selects use the browser's default outline.
- Only native `button`, `a`, `input` and `select` elements and the native confirm: all keyboard operable.
- Login and register set `autoComplete` (`username`, `current-password`, `email`, `new-password`).

Contrast of the real pairs (WCAG 2 formula; OKLCH converted to sRGB, `/5` and `/10` blended over the
surface). Text needs 4.5:1, UI boundaries and focus indicators 3:1:

| Pair | Where | Ratio | AA |
|---|---|---|---|
| `foreground` on `background` | body text in cards | 17.72 | pass |
| `foreground` on `muted` | ghost/outline button hover | 16.25 | pass |
| `muted-foreground` on `background` | descriptions, headers, nav | 4.85 | pass |
| `muted-foreground` on `muted` | not used today | 4.45 | fail: avoid |
| `primary-foreground` on `primary` | primary button | 7.56 | pass |
| `primary` on `background` | text links | 7.78 | pass |
| `white` on `destructive` | Delete button | 4.78 | pass |
| `destructive` on `background` | field errors | 4.78 | pass |
| `destructive` on `destructive/5` | `Alert` in a card | 4.43 | **fail** |
| `destructive` on `destructive/5` over `muted` | `Alert` on the reports page | 4.07 | **fail** |
| `primary` on `primary/10` | default badge | 6.63 | pass |
| `emerald-700` on `emerald-500/10` | success badge | 4.88 | pass |
| `amber-700` on `amber-500/10` | warning badge | 4.67 | pass |
| `ring` vs `background` | focus ring | 4.97 | pass |
| `input` vs `background` | input and outline button border | 1.27 | **fail** |

Known accessibility gaps: see [Gaps](#gaps).

## Responsive

Only the `sm` breakpoint (40rem, 640px) is used: the reports stats go from one column to five, the backoffice
create form from one column to four (its button gets `sm:mt-6` to line up with the inputs). Everything else
is fluid: the `max-w-5xl` column with `px-4`, cards stack, tables scroll sideways inside their card
(`overflow-x-auto`), card headers keep title and select on one row. The header is one row with no wrap or
menu, so with every admin link it may not fit the narrowest phones (unverified).

## Writing

- Sentence case everywhere: "Sign in", "Create an account", "New account", "Load more".
- Buttons are verbs for the action: Save, Edit, Delete, Cancel, Create account, Sign out. While pending,
  the same verb with "…": "Saving…", "Signing in…".
- Field errors say what to do: "Enter your email or username", "Enter a valid email", "At least 12 characters".
- Confirmations name the item and the consequence: "Delete ada? They can no longer sign in."
- Empty states are one short sentence: "No accounts.", "No registrations in this period." A missing value is "—".
- Today server messages are shown as sent ("invalid credentials", "email or username already registered"),
  statuses as raw values (`ACTIVE`, `account.deleted`), and some descriptions name internals
  ("MongoDB $facet / PostgreSQL GROUP BY"). New copy should not; see [Gaps](#gaps).

## Quality bar

A screen passes before merge when:

- [ ] Its route, guard and nav link are in the [navigation map](#navigation-map) and work with each flag on and off.
- [ ] Loading, empty, error, success and no-access states are all designed (see [Patterns](#patterns)).
- [ ] One primary button per form; destructive actions use `destructive` and confirm.
- [ ] Keyboard only: every control is reachable in order, focus is visible, Enter submits.
- [ ] Every input has a label; errors use `FormField` (or `aria-invalid` + `aria-describedby`).
- [ ] Only tokens from `styles.css`; text ≥ 4.5:1, boundaries and focus ≥ 3:1.
- [ ] Works at 375px wide: no page-level sideways scroll (tables may scroll inside their card).
- [ ] Copy follows [Writing](#writing).
- [ ] This page is updated, and new gaps are in the feature's `plan.md` or, if cross-cutting, in
      [backlog.md](../planning/backlog.md).

## Gaps

Known gaps are tracked in one place each, not here:

- **Cross-cutting** (contrast, input borders, `h1` and page title, focus on route change, "Loading…" not
  announced, not-found page, raw server errors, raw status values and internal terms, narrow-screen nav,
  select styling): [backlog](../planning/backlog.md).
- **One screen or feature**: the "UI gap" lines in the feature plans:
  [001 register](../planning/features/001-member-registration/plan.md#risks-and-follow-ups) ·
  [002 sign-in and sessions](../planning/features/002-sign-in-and-sessions/plan.md#risks-and-follow-ups) ·
  [003 account and status](../planning/features/003-account-profile-and-status/plan.md#risks-and-follow-ups) ·
  [004 backoffice accounts](../planning/features/004-backoffice-account-management/plan.md#risks-and-follow-ups) ·
  [005 reports](../planning/features/005-reports-and-audit-log/plan.md#risks-and-follow-ups).
