# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

- The toggle is a "Dark mode" switch pinned to the bottom of the sidebar, so it's in the same place on every page, Page not found included. Page headers don't change.
- Dark mode uses the brand skill's dark surfaces: a `#04232E` page with black panels and cards.
- Negotiation's stage color is Midnight, which almost disappears on those surfaces. In dark mode it becomes Sea Mist `#CDD8DB` with Midnight text, on pills, board headings and the funnel. Lost moves to a darker grey, so the two don't look alike.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
4. The axe checks in `e2e/accessibility.spec.ts` run on every screen and every dialog in both modes, and pass.
