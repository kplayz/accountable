# Plan: dark mode

How it works: every color is already a CSS variable in `frontend/src/styles/index.css`, and Tailwind's color utilities read those variables (`.bg-page{background-color:var(--color-page)}` in the built CSS). Dark mode adds one block to that file that gives the variables their dark values when `<html>` has the `dark` class. The class goes on `<html>`, not on the app's root element, because dialogs, menus and messages render in portals outside it. A few lines in `index.html` set the class from the saved choice before the page draws, and the sidebar's switch sets it and saves it. Nothing else in the app needs to know which mode it's in.

No new dependencies. The switch is a plain `<button role="switch">`, so it doesn't need Radix's Switch package.

## Files that change

**Styles and page**

| File | Change |
|---|---|
| `frontend/src/styles/index.css` | One `.dark` block with the dark value of every color token in spec 3.6, and `color-scheme: dark` so scrollbars and the date pickers follow. New tokens, all with today's light values: `raised` (dialogs, menus, pickers, tooltips, messages), `midnight` (Midnight in both modes: the sidebar, and text on Sea Green, Marigold and Coral), `on-ink` (text on an ink fill), `danger` (`#C8234F` in both modes), `overlay` (the dialog backdrop), `focus` (the focus ring), and stage tokens for the fills and heading text that differ by mode (Negotiation, Lost, and New's `#0B6E8F` heading). The focus ring rule uses `focus`. Shadows are rebuilt from color variables, so they can turn black in dark mode (see Risks). |
| `frontend/index.html` | A short inline script in `<head>` that reads `accountable-theme` from `localStorage` and adds `dark` to `<html>`, inside a `try`, so storage that can't be read means light, with no error. |

**Components**

| File | Change |
|---|---|
| `frontend/src/app/ThemeToggle.tsx` (new) | The "Dark mode" switch: moon icon, label, switch. It reads its starting state from the class on `<html>`, so `index.html` is the only place that reads the saved choice. Changing it sets the class and saves `light` or `dark`, and ignores storage errors. |
| `frontend/src/app/Sidebar.tsx` | The sidebar becomes a flex column with the switch pinned to the bottom. `bg-ink` becomes `bg-midnight`, and the active link's text becomes `text-midnight`, so neither turns Sea Mist in dark mode. |
| `frontend/src/lib/stages.ts` | The hex values become `var(--color-…)` token names. |
| `frontend/src/pages/dashboard/chart.tsx` | `CHART` holds `var(--color-…)` names instead of hex, and the tooltip uses `bg-raised`. `RevenueChart`, `WonChart` and `Funnel` read `CHART` and the stage colors, so they don't change. |
| `frontend/src/components/ui/button.tsx` | The primary button's text becomes `text-midnight`, and the delete button's fill becomes `bg-danger`. |
| `frontend/src/components/ui/checkbox.tsx` | The tick becomes `text-midnight`, since it sits on Sea Green. |
| `frontend/src/components/StatusFilter.tsx`, `frontend/src/components/ActivityForm.tsx` | The chosen option goes from `bg-ink text-white` to `bg-ink text-on-ink`. |
| `frontend/src/components/ui/dialog.tsx`, `alert-dialog.tsx` | The backdrop goes from `bg-ink/40` to `bg-overlay`, and the panel from `bg-panel` to `bg-raised`. |
| `frontend/src/components/ui/popover.tsx`, `select.tsx`, `tooltip.tsx`, `sonner.tsx` | `bg-panel` becomes `bg-raised`, and Sonner's "white panel" comment goes. |

**Unit tests**

| File | Change |
|---|---|
| `frontend/src/test/setup.ts` | After each test, clear `localStorage` and remove the `dark` class, so one test's mode can't leak into the next. |
| `frontend/src/app/ThemeToggle.test.tsx` (new) | The switch (see Proof). |
| `frontend/src/app/savedMode.test.ts` (new) | Runs the script from `index.html` against different saved values. |
| `frontend/src/styles/tokens.test.ts` (new) | Contrast of every text and background pair in both modes, read from `index.css`, and a scan of `frontend/src` for stray colors. |
| `frontend/src/app/Sidebar.test.tsx`, `router.test.tsx` | The switch is in the sidebar, Page not found included. |
| `frontend/src/lib/stages.test.ts` | Expects token names instead of hex values. |

**End-to-end tests**

| File | Change |
|---|---|
| `e2e/helpers.ts` | `startInDarkMode(page)`: saves `dark` through `page.addInitScript`, so the page is dark from its first load. |
| `e2e/dark-mode.spec.ts` (new) | The switch, the reloads and the no-flash check (see Proof). |
| `e2e/accessibility.spec.ts` | The two axe tests, for screens and for dialogs and pickers, run once per mode. The Tab test also expects the "Dark mode" switch, with its Sea Green ring, and checks the light Cerulean ring in dark mode. |
| `e2e/.tmp/look.spec.ts` (not committed; `e2e/.tmp/` is git-ignored) | Light mode before and after, and the screenshots for the docs. It's run by path, by hand, and deleted at the end. |

**Docs**

| File | Change |
|---|---|
| `docs/changes/dark-mode/dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png` (new) | Success criterion 3. |
| `docs/spec.md` | 3.10 gains the token tests and the no-flash test, plus anything the build changes. |
| `docs/STATUS.md` | Dark mode is done. |

## Order of work

Each phase ends with `npm run check:quick` passing. Phases 3 and 5 end with the full `npm run check`.

**Phase 0: baseline, before any code changes**

1. Run `npm run check` to confirm the branch starts green.
2. Write `e2e/.tmp/look.spec.ts`. It uses Playwright's built-in `toHaveScreenshot` at zero tolerance, through the e2e config, so it gets its own seeded database and never touches `data/accountable.db`. It covers:
   - the dashboard, Organizations, a contact's page, Deals and the pipeline
   - the deal dialog with the organization picker open
   - a delete confirm
3. Run it with `--update-snapshots` to record today's light mode. Note the date: the sample data and the dashboard's date are counted from today, so the comparison only holds on the same day (see Risks).

**Phase 1: tokens, with light mode unchanged**

1. Add the new tokens with today's light values. Move each component in "Components" onto them, and point `stages.ts` and `chart.tsx` at `var(--color-…)`.
2. Rebuild the shadow tokens from color variables. Confirm in the built CSS that the shadow utilities now refer to a variable, not a fixed color.
3. Update `stages.test.ts`.
4. Run the look spec. It must match the baselines exactly.
5. Add the `.dark` block with the values from spec 3.6, and `color-scheme: dark`.
6. Write `tokens.test.ts`, with the contrast pairs and the stray-color scan, and make it pass.

**Phase 2: the switch and the saved choice**

1. Add the inline script in `index.html`, `ThemeToggle`, the sidebar layout and the `setup.ts` reset.
2. Write `ThemeToggle.test.tsx` and `savedMode.test.ts`, and update the sidebar and router tests.
3. Run the look spec again, with the switch hidden through its `style` option. It must still match the baselines, which proves the switch doesn't move anything else in the sidebar.

**Phase 3: end-to-end**

1. Add `startInDarkMode` and `e2e/dark-mode.spec.ts`.
2. Run `accessibility.spec.ts` in both modes. Fix anything axe finds by changing token values in `index.css` only, never with a one-off class.
3. Run `npm run check`.

**Phase 4: screenshots and a look by eye**

1. Add a step to the look spec that saves the four PNGs to `docs/changes/dark-mode/`, at the e2e viewport of 1440 by 900.
2. In dark mode, also look at what axe doesn't judge: a picker open inside a dialog, a dragged card and its slot, a message, a tooltip on each chart, the date picker and the funnel bands. Fix tokens if needed. These extra screenshots aren't kept.
3. Ask the owner to review the dark colors in the screenshots. Most of them aren't in the brand skill.

**Phase 5: docs and finish**

1. Update spec 3.10 and anything else the build changed, then `docs/STATUS.md`.
2. Run the look spec a last time, then delete it and its snapshots.
3. Run `npm run check`. Then the usual Deploy steps: review, `docs/IMPROVE.md`, merge.

## Risks

- **Tailwind builds shadow colors into its CSS.** The built CSS has `.shadow-card{--tw-shadow:0 1px 2px var(--tw-shadow-color,#073b4c12)}`: the Midnight shadow color is copied in at build time, so giving `--shadow-card` a dark value in `.dark` would do nothing. Plan: write the shadow tokens with a color variable and check the build output in phase 1. If Tailwind won't keep a variable there, shadows stay Midnight in dark mode, where they barely show. Cards still stand out, since they're black on the `#04232E` page.
- **`ink` is used for two different jobs.** It's the text color, which should turn Sea Mist, and it's also used as a fill and as text on brand colors, which shouldn't. Missing one gives Sea Mist on Sea Green, about 1.2:1, or a Sea Mist sidebar. I found every case with a grep: the sidebar, the active link, the primary button, the checkbox tick, the chosen filter option and the dialog backdrop. axe would catch a missed text case. It wouldn't catch the checkbox tick, which is an icon, so the screenshots and the token test cover that.
- **Raised over raised.** In dark mode, a picker opened inside a dialog is Midnight on Midnight, and only a black shadow shows its edge. It's checked by eye in phase 4. If it's too faint, the picker gets a slightly lighter raised token.
- **axe only judges what's on screen.** It doesn't check hover colors, the drag slot, pills that no sample deal happens to show, or text in the charts' SVG. `tokens.test.ts` checks every pair from the token values, whether or not it's on screen.
- **Light mode could drift by a shade.** For example, `bg-ink/40` becoming an `overlay` token could change the color by one step. The look spec compares at zero tolerance, so any drift shows up. Its baselines are only good for the day they're taken, because the sample data moves with today. If the work runs past that day, take the baselines again from `main` in a `git worktree`.
- **The `index.html` script sits outside the type checker, ESLint and coverage.** It's kept to a few lines. `savedMode.test.ts` runs the real script from the file, and the no-flash e2e test proves it works in the browser.
- **The storage key and class name are written in two places,** `index.html` and `ThemeToggle.tsx`. `savedMode.test.ts` saves a choice through the switch and then runs the script, so the two can't drift apart.
- **The end-to-end run gets longer.** The two axe tests run twice. Only those two do, plus the new dark mode spec.

## Proof

**Unit tests (Vitest)**

- `ThemeToggle.test.tsx`:
  - a switch named "Dark mode" is off by default
  - clicking it, or pressing Space on it, turns dark mode on and off, sets the `dark` class and saves `dark` or `light`
  - it starts on when the page already has the `dark` class
  - a save that throws doesn't stop the switch or log an error
- `savedMode.test.ts`, which runs the script from `index.html`:
  - a saved `dark` gives the `dark` class
  - `light`, nothing saved, an unknown value or storage that throws gives no class, with no error
  - a choice saved by the switch is read back correctly
- `tokens.test.ts`, contrast:
  - in both modes, ink, ink-muted and the five text shades are at least 4.5:1 on page, panel, raised, hover and slot
  - each pill's text is at least 4.5:1 on its tint
  - each column heading's text is at least 4.5:1 on its fill
  - on-ink on ink, Midnight on Sea Green and white on danger are at least 4.5:1
- `tokens.test.ts`, one place for colors: no hex, `rgb(` or `rgba(` value in `frontend/src` outside `index.css` and the tests, and no `dark:` class anywhere.
- `Sidebar.test.tsx` and `router.test.tsx`: the switch is in the sidebar on a section page and on Page not found.
- `stages.test.ts`: the stage colors are tokens.
- Both unit suites keep 80% coverage.

**End-to-end tests (Playwright)**

- `dark-mode.spec.ts`, "the switch turns dark mode on, and it stays on after a reload" (success criterion 2):
  1. The dashboard opens in light mode with the switch off.
  2. Turning it on darkens the page to `#04232E`, and the chart's axis labels change to the dark muted color.
  3. After a reload, the page is still dark and the switch still on.
  4. The switch is there, and on, on Organizations, a deal's page, the pipeline and Page not found.
  5. After turning it off and reloading, the page is light again.
- `dark-mode.spec.ts`, "a dark reload is dark before the app's code runs": with `dark` saved, the app's script (`/src/main.tsx`) is replaced with an empty module. The page still has the `dark` class and the dark background, so nothing can flash light first.
- `accessibility.spec.ts` (success criterion 4):
  - axe finds no serious or critical problems on every screen, and in every dialog and picker, in light mode and again in dark mode
  - Tab reaches the "Dark mode" switch with a Sea Green ring, and the ring is the light Cerulean `#5CC3E6` in dark mode
- All the other end-to-end tests pass unchanged, which shows that light mode is still the default and behaves as before.

**Other proof**

- The look spec matches its light mode baselines exactly at the end of phases 1, 2 and 5, so light mode looks the same apart from the switch. It's run by hand and not committed, because screenshots differ between Windows and CI's Ubuntu.
- The four screenshots are in `docs/changes/dark-mode/` (success criterion 3).
- `package.json`, `package-lock.json` and `uv.lock` don't change: no new dependencies.
- `npm run check` passes (success criterion 1).
