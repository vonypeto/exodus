# Web app design system (`apps/web`)

Reference for every screen: how it looks today, the rules it follows, the known gaps. Read it before changing a
screen and pass the [quality bar](#quality-bar) before merge. Stack, commands, adding a component, feature
flags: [frontend guide](../guides/frontend.md). Change this page in the same pull request as the code.

## Product context

- **Visitors** see only `/login` and `/register`.
- **Members** register, sign in and edit their own first name, last name and phone number on `/account`;
  they see their username, email and account status.
- **Admins** (role `ADMIN`) work in the backoffice. On `/backoffice/accounts` they create accounts (with the
  Member or Admin role), search by email, filter by status, edit name and phone number, change status (with
  a confirm step and an optional reason) and delete (soft delete, status `DELETED`). On `/backoffice/reports`
  they see totals by status, registrations per day and the audit log. Each backoffice page is behind a
  feature flag. Admins can also open `/account`.

Two modes: **member self-service** (one narrow card per page) and **backoffice** (a page heading, then
full-width stacked cards with tables).

## Principles

1. **The server is the source of truth.** After a change the UI shows what the server returned (the
   response put into the cache, or a refetch), never a local guess.
2. **Guard before render.** Redirects run in `beforeLoad`; nav links a user cannot open are hidden.
3. **One primary action per form.** One `default` button; the rest are `outline` or `ghost`.
4. **Ask before a change that blocks someone.** Delete asks in the browser's confirm dialog and is final (a
   deleted row is locked); a status change asks in an inline confirm row.
5. **Errors show where they happen.** Field errors under the field, server errors in an `Alert` above the
   form or table, in plain words.
6. **No double submits.** Buttons are disabled while their request runs and say what is happening.
   Exceptions today: Delete is only disabled (no pending label), and while one delete or status change runs,
   every row's Delete or status control is disabled.

## Aesthetic direction

Functional, calm, compact: white cards on a light grey page, one blue accent, red only for errors, deletions
and Delete, the system font at 14px. Avoid decoration (images, gradients, extra accent colours, heavy
shadows, animation); prefer a dense table to a grid of big cards.

## Navigation map

Solid arrows: links and redirects after an action. Dashed arrows: guard redirects (`beforeLoad`).

```mermaid
flowchart TD
    Open(["Open the app or click Exodus"]) --> Root{"/ (redirect only)"}
    Root -->|visitor| Login["/login<br/>Sign in"]
    Root -->|member| Account["/account<br/>Your account"]
    Root -->|admin| BA["/backoffice/accounts<br/>Accounts"]
    Login -->|"Create one"| Register["/register<br/>Create an account"]
    Register -->|"Sign in"| Login
    Login -->|"signed in"| Root
    Register -->|"registered and signed in"| Account
    Login -.->|"already signed in"| Root
    Register -.->|"already signed in"| Root
    Account -.->|visitor| Login
    BA -.->|visitor| Login
    BA -.->|"member, or flag admin-accounts off"| Account
    BR["/backoffice/reports<br/>Reports"] -.->|visitor| Login
    BR -.->|"member, or flag admin-reports off"| Account
    Header["Header links"] -->|"Account (signed in)"| Account
    Header -->|"Backoffice (admin and admin-accounts)"| BA
    Header -->|"Reports (admin and admin-reports)"| BR
    Header -->|"Sign in, or Sign out"| Login
    Ended(["Session renewal refused"]) -->|"/login?ended=expired or disabled"| Login
```

| Route | Screen (`h1`) | Who can open it | Where others are sent |
|---|---|---|---|
| `/` | none (redirect) | everyone | visitor → `/login`; admin → `/backoffice/accounts`; member → `/account` |
| `/login` | Sign in | visitors | signed in → `/` |
| `/register` | Create an account | visitors | signed in → `/` |
| `/account` | Your account | anyone with a session | visitor → `/login` |
| `/backoffice/accounts` | Accounts: New account + All accounts | admin, flag `admin-accounts` on | visitor → `/login`; member or flag off → `/account` |
| `/backoffice/reports` | Reports: stats, Registrations per day, Audit log | admin, flag `admin-reports` on | visitor → `/login`; member or flag off → `/account` |
| anything else | Page not found, with "Go to the home page" | everyone | — |

Guards: `routes/index.tsx`, `routes/account.tsx`, `features/auth/require-guest.ts`,
`features/backoffice/require-admin.ts`. Roles come from the access token claims (`lib/session.ts`) and only
decide what the UI shows; the services check every request.

## Layout

The shell (`routes/__root.tsx`): a white header with a bottom border, then `<main>`. Header and main share
one centred column, `max-w-5xl` (64rem) with `px-4`; the header row is `py-3 text-sm gap-x-4` and wraps
(`flex-wrap`, `gap-y-2`); main is `py-8`. The page background is `muted`.

```text
┌──────────────────────────────────────────────────────────────┐
│ Exodus  Account  Backoffice  Reports                Sign out │ header (links by role/flag)
├──────────────────────────────────────────────────────────────┤
│                 page background: muted grey                  │
│  Page title (h1, backoffice pages)                           │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ Card title (h2)               [search] [filter select] │  │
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

Page shapes: `/login`, `/register`, the not-found and error screens are one centred card (`mx-auto max-w-sm`)
whose title is the `h1`; `/account` is one card `max-w-lg` (left-aligned) whose title is the `h1`; backoffice
pages put the `h1` above full-width stacked cards (`space-y-6`). Reports first shows six stat cards
(Accounts, then one per status), 2 per row on phones, 3 from `sm`, 6 from `lg`.

## Visual language

Colour tokens (`src/styles.css`, `@theme`; hex is the computed sRGB value):

| Token | Value | Hex | Use |
|---|---|---|---|
| `background` | `oklch(1 0 0)` | `#ffffff` | header, inputs, selects, outline buttons |
| `foreground` | `oklch(0.21 0.01 260)` | `#16181d` | body text |
| `card` | `oklch(1 0 0)` | `#ffffff` | cards |
| `muted` | `oklch(0.97 0.005 260)` | `#f3f5f9` | page background, ghost and outline button hover |
| `muted-foreground` | `oklch(0.55 0.02 260)` | `#6b727e` | descriptions, hints, inactive nav links, table headers, loading, empty and status text |
| `border` | `oklch(0.92 0.01 260)` | `#e1e5eb` | every border (base layer), card and table lines |
| `input` | `oklch(0.64 0.01 260)` | `#898c92` | input, select and outline button borders |
| `ring` | `oklch(0.55 0.15 265)` | `#466cc8` | focus ring on buttons, inputs and selects |
| `primary` | `oklch(0.45 0.18 265)` | `#2249b7` | primary button, text links, default badge, chart bars |
| `primary-foreground` | `oklch(0.99 0 0)` | `#fcfcfc` | text on primary |
| `destructive` | `oklch(0.53 0.2 27)` | `#c51e21` | Delete button (white text), alerts, field errors, invalid input border, deleted badges |

Outside the tokens: success badge `emerald-700` on `emerald-500/10`, warning badge `amber-700` on
`amber-500/10`, Delete button text `white`. **Dark mode: no** (no dark tokens, no `dark:` classes).

**Typography:** Tailwind's default sans stack (system UI), `antialiased`. `text-sm` (14px) for nav, controls,
tables and descriptions; `text-xs` (12px) for badges, field errors, hints, stat labels and mono cells. Page
titles (`h1`, `PageTitle`) are `text-2xl font-semibold` on backoffice pages and `text-lg font-semibold` when
they head a card; card titles are `text-lg font-semibold` (`h2`); stat values `text-2xl font-semibold`;
`font-medium` for buttons, labels and table headers; `font-mono` for ids; `tabular-nums` for numbers and
dates.

**Spacing** (Tailwind 0.25rem scale): card `p-6` (stats `p-4`), card header `mb-4 space-y-1`, cards
`space-y-6`, form fields `space-y-4` (backoffice create form `gap-3`), label to input `space-y-1.5`, table
cells `px-3 py-2` with `h-10` headers. **Radius:** `rounded-md` (0.375rem) for buttons, inputs, selects,
badges, alerts; `rounded-xl` (0.75rem) for cards; `rounded-full` for chart bars. **Shadow:** `shadow-sm` on
cards, inputs and selects only.

## Components

In `src/components/` (shadcn/ui style, copied in, styled with the tokens above):

| Component | Variants and props | When to use |
|---|---|---|
| `Button` (`ui/button.tsx`) | `variant`: `default`, `outline`, `ghost`, `destructive`; `size`: `default` (h-9), `sm` (h-8), `lg` (h-10); `asChild` | `default` for the one primary action, `outline` for secondary (Edit, Load more, Try again on the accounts table), `ghost` for low emphasis (Sign out, Cancel), `destructive` for Delete. `lg` and `asChild` are unused today |
| `Input` (`ui/input.tsx`) | none; `aria-invalid` turns the border `destructive` | text entry; inside a form use `FormField`, inline (table edit row, search box) give it an `aria-label` |
| `Select` (`ui/select.tsx`) | none; a native `<select>` styled like `Input` (h-9; pass `h-8` in table rows) | status filter, status control, period, role. Give it a `Label` or an `aria-label` |
| `Label` (`ui/label.tsx`) | none (Radix label) | always paired with an input or select |
| `FormField` (`form-field.tsx`) | props `id`, `label`, `hint`, `error` | every form field: label, input, then the hint or (replacing it) the error, wired with `aria-describedby` |
| `PageTitle` (`page-title.tsx`) | `className` | the page's one `h1`; sets the tab title to "<title> · Exodus" and takes focus after a navigation |
| `LiveStatus` (`live-status.tsx`) | `className` | a loading message that must be announced: a `role="status"` region that mounts empty, then gets its text |
| `NotFound`, `PageError`, `PageLoading` (`route-states.tsx`) | none | the router's not-found, error ("Something went wrong" + Try again) and pending (after 1 s) screens |
| `Card`, `CardHeader`, `CardTitle` (`h2`), `CardDescription` (`ui/card.tsx`) | none | every page section |
| `Badge` (`ui/badge.tsx`) | `default`, `success`, `warning`, `destructive` | account status (Active `success`, Deleted `destructive`, others `warning`) and audit action (Deleted `destructive`, others `default`) |
| `Alert` (`ui/alert.tsx`) | none (error style only), `role="alert"` | a server or page error |
| `Table`, `TableHead`, `TableCell` (`ui/table.tsx`) | none; wraps the table in `overflow-x-auto` | lists; `thead`, `tbody` and `tr` are plain elements |

Labels for statuses, audit actions and changed fields live in `lib/labels.ts`; error sentences in
`errorMessage` (`lib/api.ts`). To add a component, copy it in as shadcn does
([frontend guide](../guides/frontend.md#components)), use only the tokens above, then add a row here.

## Patterns

**Forms**

- Label above each input (`FormField`); one column, except the backoffice create form (four columns from
  `sm`: Email, Username, Password, Role).
- Validation: react-hook-form + zod, default timing: errors appear on first submit, then update as you type.
  Every react-hook-form form (sign in, register, backoffice create) sets `noValidate`, so the app's messages
  show, not the browser's; the create form reuses the `/register` rules and wording. The `/account` profile
  form has no client schema (only `maxLength` 100, 100 and 32); the server validates.
- Hints: a rule the user needs before typing shows under the field in `muted-foreground`: "At least 12
  characters." (new passwords), "International format, for example +44 20 7946 0958." (phone). An error
  replaces the hint.
- Errors: field errors under the field (`text-xs text-destructive`); server errors in an `Alert` at the top
  of the form (sign in, register, account, backoffice create) or of the All accounts card (list, edit,
  status, delete); on reports, one `Alert` at the top of the page.
- Submit: the button is disabled while pending and shows a pending label: "Signing in…", "Creating
  account…", "Saving…" (profile and edit row), "Creating…" (backoffice create), "Changing…" (status), "Loading…"
  (Try again, Load more).
- After success: sign in → `/` (then by role); register → `/account`; profile → "Saved" next to the button;
  backoffice create → "Created {username}. They can sign in in a moment." next to the button, the form
  clears and the account is put first in the loaded lists it matches; delete → "Deleted {username}." above
  the table.

**Tables and lists**

- Cursor pages of 20. A centred `outline` "Load more" button under the table, "Loading…" while fetching,
  hidden when there is no next page. No page numbers, no sorting.
- Filters sit in the card header: a search box "Search by email" (accounts; parts of an email from 3
  characters, 300 ms after typing stops; 1–2 characters show "Type at least 3 characters" and send nothing),
  a status `Select` with "All statuses" plus every status (accounts), and "Last 7/30/90 days" (reports).
  Changing a filter or the search starts the list again from the first page and closes any open edit or
  confirm row.
- Row actions sit in a right-aligned Actions column: Edit (`outline sm`), Delete (`destructive sm`), and an
  inline status control. Buttons and controls are named after the account ("Edit ada", "Status for ada"). A
  missing name shows "—".
- **Edit row:** Edit turns the row's Name cell into First name, Last name and Phone number inputs with Save
  and Cancel. Focus moves to First name; Enter saves, Escape cancels; Save reads "Saving…" and both buttons
  are disabled while it runs. Focus returns to the row's Edit button afterwards.
- **Confirm row:** picking a status opens a row under the account: "Change {username} from {old} to {new}?
  They can no longer sign in." (or "They can sign in."), a "Reason (optional)" input that takes focus, and
  "Change status" / "Cancel". Enter confirms, Escape cancels; focus then returns to the status control.

**Feedback states**

| State | What the user sees |
|---|---|
| Loading | an announced "Loading…" (`LiveStatus`): one table row (accounts, audit log), a line (`/account`, registrations per day); Load more: "Loading…", announced as "Loading more accounts…" or "Loading more changes…"; stats: "—"; a slow page: the router's "Loading…" card |
| Empty | after a successful load only: "No accounts.", "No accounts match." (search or filter), "No registrations in this period.", "No changes yet." |
| Error | an `Alert` with a plain sentence for the error code or status, never the server's text; a failed first load of `/account` or the accounts list adds "Try again"; a failed background refresh of `/account` keeps the form and says "Showing the last loaded details." with the error; an error nothing handled: the "Something went wrong" card with Try again |
| Success | announced (`role="status"`): "Saved", "Created {username}. They can sign in in a moment.", "Deleted {username}."; elsewhere the new data simply appears (row replaced, navigation). No toasts |

**Destructive actions:** Delete opens `window.confirm("Delete <username>? They can no longer sign in.")`.
A `DELETED` row has Edit, Delete and its status control disabled, and Deleted is never offered as a status
choice. A status change, suspend included, asks first in the confirm row.

**Access and redirects:** see the [navigation map](#navigation-map). Nav links follow role and flag; a
guard redirects without showing the page. Signed-in users who open `/login` or `/register` are sent to `/`.

**Sessions:** tokens live in `sessionStorage`: a reload keeps you signed in, closing the tab signs you out.
On a `401` the app renews the token once (one renewal shared by parallel requests) and retries, unseen. If
the renewal is refused, the session and all cached data are dropped and the app opens `/login` with "Your
session has ended. Sign in again." (`?ended=expired`) or "This account is disabled. Contact an
administrator." (`?ended=disabled`). If the renewal cannot reach the server, or gets a server error or
`429`, the session is kept and the request's error shows. Sign out calls the auth service without a renewal,
opens `/login` and clears all cached data.

## Interaction rules

- **Saving is explicit.** Forms save on submit, Save or Enter; nothing autosaves. A status change saves only
  after "Change status".
- **Unsaved changes** are not tracked: leaving the page, Cancel, Escape, Edit on another row, or a new search
  or filter drops the edits without a warning. A failed background refresh of `/account` keeps them.
- **Confirmation** for Delete (native confirm dialog) and for status changes (inline confirm row).
- **After a mutation:** the profile and row changes (name and phone, status, delete) put the server's
  response into the cache (the accounts list is a projection and may lag); create puts the new account first
  in the loaded lists it matches; an account deleted elsewhere (`410`) reloads the list; sign out and a
  session end clear the whole cache.
- **Focus:** after a navigation (not the first page load) focus moves to the new page's `h1`. A failed
  submit of a react-hook-form form moves focus to the first invalid field. On the accounts page: opening an
  edit row focuses First name, opening a confirm row focuses the reason, and closing either returns focus to
  the control that opened it; after a delete, or a `410`, focus moves to the "All accounts" heading. Errors
  are announced by `role="alert"`.

## Motion

Only `transition-colors` on `Button` (hover and focus colour). No animations, page transitions or
skeletons. Keep it that way; any new motion must be short and respect `prefers-reduced-motion`.

## Accessibility

Target: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA.

What the code does today:

- `lang="en"`; landmarks `header`, `nav`, `main`; the active nav link gets `aria-current="page"` (TanStack
  `Link`) and darker text.
- One `h1` per page (`PageTitle`) and a tab title per page ("Accounts · Exodus"); card sections are `h2`.
- Every form input has a `<label htmlFor>` (`FormField`, or `Label` for the role select); selects, the
  search box and inline inputs have an `aria-label`; row controls name their account.
- Hints and field errors are tied to their input with `aria-describedby`; errors also set `aria-invalid`;
  `Alert` has `role="alert"`.
- Loading, "Saved", "Created …" and "Deleted …" messages are in `role="status"` regions; loading messages use
  `LiveStatus` so they are announced.
- Buttons, inputs and selects show a `focus-visible` 2px `ring`; links use the browser's default outline.
- Only native `button`, `a`, `input` and `select` elements and the native confirm: all keyboard operable;
  edit and confirm rows take Enter and Escape.
- Login, register and the profile form set `autoComplete` (`username`, `current-password`, `email`,
  `new-password`, `given-name`, `family-name`, `tel`).

Contrast of the real pairs (WCAG 2 formula; OKLCH converted to sRGB, `/5` and `/10` blended over the
surface). Text needs 4.5:1, UI boundaries and focus indicators 3:1. `apps/web/tests/styles.test.ts` checks
the destructive and input pairs against `styles.css`:

| Pair | Where | Ratio | AA |
|---|---|---|---|
| `foreground` on `background` | body text in cards | 17.72 | pass |
| `foreground` on `muted` | ghost/outline button hover | 16.25 | pass |
| `muted-foreground` on `background` | descriptions, hints, headers, nav | 4.85 | pass |
| `muted-foreground` on `muted` | not used today | 4.45 | fail: avoid |
| `primary-foreground` on `primary` | primary button | 7.56 | pass |
| `primary` on `background` | text links | 7.78 | pass |
| `white` on `destructive` | Delete button | 5.85 | pass |
| `destructive` on `background` | field errors | 5.85 | pass |
| `destructive` on `destructive/5` | `Alert` in a card | 5.40 | pass |
| `destructive` on `destructive/5` over `muted` | `Alert` on the reports page | 4.96 | pass |
| `destructive` on `destructive/10` | deleted badges | 4.96 | pass |
| `primary` on `primary/10` | default badge | 6.63 | pass |
| `emerald-700` on `emerald-500/10` | success badge | 4.88 | pass |
| `amber-700` on `amber-500/10` | warning badge | 4.67 | pass |
| `ring` vs `background` | focus ring | 4.97 | pass |
| `input` vs `background` | input, select and outline button border | 3.36 | pass |
| `input` vs `muted` | the same borders next to the page background | 3.08 | pass |

Known accessibility gaps: see [Gaps](#gaps).

## Responsive

Breakpoints `sm` (40rem, 640px) and `lg` (64rem, 1024px): the reports stats go from 2 per row to 3 (`sm`) and
6 (`lg`); the backoffice create form from one column to four (`sm`). Everything else is fluid: the
`max-w-5xl` column with `px-4`, cards stack, the header links and card headers (title, search, filter) wrap,
and tables scroll sideways inside their card (`overflow-x-auto`), including the wider edit row.

## Writing

- Sentence case everywhere: "Sign in", "Create an account", "New account", "All accounts", "Load more".
- Buttons are verbs for the action: Save, Edit, Delete, Cancel, Create account, Change status, Try again,
  Sign out. While pending, the same verb with "…": "Saving…", "Signing in…", "Changing…".
- Field errors and hints say what to do: "Enter your email or username", "Enter a valid email", "At least 12
  characters.", "Type at least 3 characters".
- Server errors are one plain sentence chosen by code or status (`errorMessage` in `lib/api.ts`): "Wrong
  email, username or password.", "That email or username is already registered.", "The server had a
  problem. Try again in a moment." Never the server's own text.
- Statuses, audit actions and changed fields use labels (`lib/labels.ts`): Active, Pending, Suspended,
  Inactive, Deleted; Created, Profile updated, Status changed, Deleted; "Status: Suspended · Reason: spam".
  No internal terms (database, event or code names) on screen.
- Confirmations name the item and the consequence: "Delete ada? They can no longer sign in.", "Change ada
  from Active to Suspended? They can no longer sign in."
- Success messages name the item: "Saved", "Created grace. They can sign in in a moment.", "Deleted ada."
- Empty states are one short sentence: "No accounts.", "No registrations in this period.", "No changes yet."
  A missing value is "—".

## Quality bar

A screen passes before merge when:

- [ ] Its route, guard and nav link are in the [navigation map](#navigation-map) and work with each flag on and off.
- [ ] It has one `h1` (`PageTitle`) and its own tab title.
- [ ] Loading, empty, error, success and no-access states are all designed (see [Patterns](#patterns)), and
      loading and success messages are announced.
- [ ] One primary button per form; destructive actions use `destructive` and confirm.
- [ ] Keyboard only: every control is reachable in order, focus is visible, Enter submits, focus goes
      somewhere sensible when the focused control disappears.
- [ ] Every input has a label; errors use `FormField` (or `aria-invalid` + `aria-describedby`).
- [ ] Only tokens from `styles.css`; text ≥ 4.5:1, boundaries and focus ≥ 3:1.
- [ ] Works at 375px wide: no page-level sideways scroll (tables may scroll inside their card).
- [ ] Copy follows [Writing](#writing).
- [ ] This page is updated, and new gaps are in the feature's `plan.md` or, if cross-cutting, in
      [backlog.md](../planning/backlog.md).

## Gaps

Known gaps are tracked in one place each, not here:

- **Cross-cutting** (the router's pending screen, reviewing screens per state): [backlog](../planning/backlog.md).
- **One screen or feature**: the "UI gap" lines in the feature plans:
  [001 register](../planning/features/001-member-registration/plan.md#risks-and-follow-ups) (one role per
  created account) ·
  [004 backoffice accounts](../planning/features/004-backoffice-account-management/plan.md#risks-and-follow-ups)
  (Delete has no pending label; one running change disables every row's control) ·
  [005 reports](../planning/features/005-reports-and-audit-log/plan.md#risks-and-follow-ups) (account ids
  instead of usernames in the audit log).
