# UI design

| Path | Holds |
|---|---|
| [design-system.md](design-system.md) | The rules every screen follows: tokens, components, patterns, accessibility, quality bar |
| `features/NNN-name/` | One folder per planning feature (same `NNN-name`) with its design artifacts, e.g. [004](features/004-backoffice-account-management/README.md) |

## Design artifacts

A screen is designed as a visual artifact before it is built:

- `*.html` mockups that open in a browser on their own: inline CSS with the token values from
  `apps/web/src/styles.css`, no external scripts, fonts or network fetches.
- Optional `*.png` screenshots of a mockup or the built page.
- A short `README.md` listing each artifact: screen, state shown, status (`exploration`, `approved`,
  `superseded`).

## Workflow

1. **Explore:** make one or more mockups, status `exploration`.
2. **Pick:** the person who owns the feature chooses one.
3. **Approve:** mark it `approved`; mark the others `superseded` or delete them (git keeps history).
4. **Link** the folder from the feature's `design.md` `## UI` section.
5. **Build** against the approved mockup; only the approved one is built.
6. **Change:** when the screen changes, update the mockup in the same pull request, or add a new one and
   supersede the old.

Mockups are optional for small changes; the design system and the wireframe in `design.md` still apply.

## Rules

- One approved mockup per screen state.
- Real copy from the spec and the design system's Writing rules, not placeholder text.
- Every state from the [quality bar](design-system.md#quality-bar) is covered by a mockup or a note in it.
- Fake data only (`ada@example.com`); no secrets, tokens or real user data.
