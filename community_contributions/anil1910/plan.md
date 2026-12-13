# Plan: the Accountable MVP

This plan builds what `docs/spec.md` describes, for the intent in `docs/intent.md`. It uses the stack in `docs/TECH_STACK.md` and builds to mockup B.

## Files that change

Nothing exists yet except the docs, so almost every file is new.

### Root

| File | What it does |
|---|---|
| `package.json`, `package-lock.json` | npm workspace with `frontend/`. Scripts: `dev` (concurrently runs uvicorn and vite), `seed`, `test` (pytest, then Vitest, then Playwright), and `test:py`, `test:unit`, `test:e2e` to run one suite |
| `pyproject.toml`, `uv.lock` | Python 3.12 project: fastapi, uvicorn, sqlalchemy, pydantic; dev group: pytest, httpx |
| `playwright.config.ts` | Uses installed Chrome (`channel: "chrome"`). Its `webServer` starts the backend on port 8001 with a test database and vite on port 5174, so tests never touch your data or a running dev server |
| `.gitignore` | Add `backend/data/` (the `*.db` rule already covers the file itself) |

### Backend (`backend/app/`)

| File | What it does |
|---|---|
| `db.py` | Engine, SQLAlchemy Core tables (organizations, contacts, deals, activities, stage_changes), `PRAGMA foreign_keys=ON`, `SET NULL` and `CASCADE` rules. Database path comes from `ACCOUNTABLE_DB`, default `backend/data/accountable.db` |
| `stages.py` | The six stages in order, their probabilities, and which ones are closed |
| `schemas.py` | Pydantic models for input and output, including "exactly one of contact or deal" and probability 0–100 |
| `deals_logic.py` | One `change_stage()` used by both the edit form and the pipeline move: logs the stage change, resets probability, sets close date to today when moving into Won or Lost. Also the position renumbering for a move |
| `timeline.py` | Builds a contact's or deal's timeline: activities plus stage changes, newest first |
| `dashboard.py` | Every dashboard figure, as a function of the database and `today`, so tests can fix the date |
| `routes/organizations.py`, `routes/contacts.py`, `routes/deals.py`, `routes/activities.py`, `routes/dashboard.py` | The API in the spec, including `delete-impact` and `POST /deals/{id}/move` |
| `main.py` | FastAPI app under `/api`. On start, creates and seeds the database if the file is missing |
| `seed.py` | Sample data built relative to today, from a fixed random seed. `python -m app.seed` drops and refills the database |

### Backend tests (`backend/tests/`)

`conftest.py` (a fresh temporary database per test, and a test client), plus `test_organizations.py`, `test_contacts.py`, `test_deals.py`, `test_move.py`, `test_activities.py`, `test_dashboard.py`, `test_seed.py`.

### Frontend (`frontend/`)

| File | What it does |
|---|---|
| `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | Vite + React + TS. The `/api` proxy target comes from an env var, so e2e can point it at port 8001 |
| `src/main.tsx`, `src/App.tsx` | Router, TanStack Query client, the top bar layout |
| `src/styles/tokens.css`, `src/styles/global.css` | Brand colors, stage colors, text shades, radii, shadows; @fontsource imports |
| `src/api/client.ts`, `src/api/queries.ts` | Fetch wrapper and one hook per query and mutation. Mutations invalidate the lists and the dashboard |
| `src/types.ts` | Record types matching the API |
| `src/lib/format.ts` | `$12,500 USD`, `$1.2M`, `Dec 10, 2026`, percentages |
| `src/lib/status.ts` | `isLate(deal, today)`, `followUpState(activity, today)` → overdue, upcoming or later |
| `src/lib/pipeline.ts` | Column and board totals, expected value, and applying a move to the cached list (for the optimistic update) |
| `src/components/` | `TopBar`, `DataTable` (TanStack Table with search and sort), `ConfirmDelete`, `OrganizationForm`, `ContactForm`, `DealForm`, `ActivityForm`, `Timeline`, `StageTag`, `LateTag`, `StageSplitBar`, `EmptyState` |
| `src/pages/` | `Dashboard`, `Organizations`, `OrganizationPage`, `Contacts`, `ContactPage`, `Deals`, `DealPage`, `Pipeline` |
| `src/pages/dashboard/` | `HeaderPanel`, `RevenueChart` (line), `WonChart` (bar), `Funnel`, `FollowUps`, `RecentActivity` |
| `src/pages/pipeline/` | `Board`, `Column`, `DealCard`, drop marker |
| `src/lib/*.test.ts` | Vitest unit tests |

### End-to-end (`e2e/`)

`helpers.ts` (reset the test database through `npm run seed` with the test path, and a reliable drag helper), plus `tables.spec.ts`, `records.spec.ts`, `activities.spec.ts`, `pipeline.spec.ts`, `dashboard.spec.ts`.

### Docs

- `docs/STATUS.md`: prerequisites (Node 24+, uv, Google Chrome for tests), the three commands, what's done. Updated at the end of every phase.
- `README.md` is not touched.

## Order of work

Four phases. Each ends with its tests passing, `npm test` green, and `docs/STATUS.md` updated.

### Phase 1: Backend, data and commands (done)

Build:

- Root `package.json`, `pyproject.toml`, and the `dev`, `seed` and `test` scripts, working on Windows.
- Tables, foreign keys, and the stage rules in `stages.py` and `deals_logic.py`.
- Every API route, including `delete-impact`, `move`, timelines and `/dashboard`.
- `seed.py` with the sample data from the spec, and create-and-seed on first start.

Done when: all pytest tests pass, `npm run seed` refills the database, and `npm run dev` serves `/api/dashboard` with sample data (vite can show a blank page for now).

Notes for Phase 2:

- There was no frontend yet, so `npm run dev` started only the API; Phase 2 added vite to it. `npm test` already runs pytest, then Vitest (in the `frontend` workspace), then Playwright, and stops with a failure if any test fails. When the first frontend unit test exists, remove `--passWithNoTests` from `frontend/package.json`, so a broken test setup cannot pass by finding no tests.
- `playwright.config.ts` already starts the backend on port 8001 with its own database, reset to the sample data each run, and `e2e/api.spec.ts` tests it through the API. Phase 2 adds a second `webServer` for vite on port 5174.
- `GET /api/health` exists, for Playwright's `webServer` to wait on.
- A follow-up is upcoming from today up to 7 days ahead (today + 7 included). `status.ts` must match `UPCOMING_DAYS` in `stages.py`.
- Editing a deal's stage in the form keeps a probability or close date typed in the same edit; otherwise it takes the new stage's.

### Phase 2: App shell, tables, record pages and activities (done)

Build:

- Vite app, proxy, fonts, brand tokens, top bar with the five tabs, "+ New deal".
- Organizations, Contacts and Deals tables: search, sort, add, edit, delete with the confirm dialog showing `delete-impact` counts. Contacts filter by status. Late tag on deals.
- Organization, contact and deal pages with their linked records.
- Timeline, "Log activity", edit, delete and mark done.
- `format.ts` and `status.ts` with their Vitest tests.
- Add vite to `playwright.config.ts`, then `helpers.ts`, `tables.spec.ts`, `records.spec.ts`, `activities.spec.ts`.

Done when: every table action works in the browser and survives a refresh, and those e2e tests pass.

Notes for Phase 3:

- The dashboard already has its header panel (date, three figures, `StageSplitBar`), follow-ups with Done checkboxes and recent activity, because `activities.spec.ts` needed the follow-ups. Phase 3 replaces the "Charts" placeholder panel in `pages/Dashboard.tsx` with the line chart, bar chart and funnel. `Pipeline.tsx` is a placeholder page.
- `StageSplitBar` and `stageColors()` (in `components/Tags.tsx`) are ready for the pipeline's open-value strip and column pills. `PROBABILITY` in `types.ts` matches `stages.py`.
- Every mutation refetches all queries (`api/queries.ts`). The pipeline's move needs a real optimistic update on top of that, with rollback on error.
- `e2e/helpers.ts` has `resetDatabase()`, a `test` that fails on any browser console error (`allowConsoleError()` for an expected one), and table helpers. The drag helper still needs writing.
- Controlled checkboxes must show their new state at once, or Playwright's `check()` sees no change: see `components/DoneCheckbox.tsx`.
- `npm run dev` runs the API without `--reload`. On Windows, uvicorn's reload stopped the whole `concurrently` group and left orphaned servers on port 8000. Restart `npm run dev` after a backend change.
- Vite 8 allows one dev server per project, so the e2e Vite server runs with `--bypass-lock` to work beside `npm run dev`.

### Phase 3: Pipeline and dashboard (done)

Build:

- Pipeline board with dnd-kit (multiple sortable containers): drag between and within columns, drop marker, optimistic update so totals change on drop, "+" per column, open-value strip, smaller Won and Lost columns set apart on the right, late cards.
- `pipeline.ts` and its Vitest tests.
- Dashboard: line chart and bar chart (Recharts) and the funnel, in place of the placeholder panel. The header panel, follow-ups and recent activity were built in Phase 2.
- `pipeline.spec.ts` and `dashboard.spec.ts`.

Done when: drag, drop and refresh keep the order and stage; the dashboard figures match the backend tests' known data; those e2e tests pass.

Notes for Phase 4:

- The board uses dnd-kit's multiple-containers recipe in `pages/pipeline/Board.tsx`, including its custom collision check. Plain `closestCorners` sent a card back and forth between two columns until React stopped with "Maximum update depth exceeded". Keep the recipe if the board changes.
- `useMoveDeal()` in `api/queries.ts` writes the move to the cached deal list in the drop handler itself, not in `onMutate`. `onMutate` runs a tick later and the board would flash back for a frame.
- `e2e/helpers.ts` has `drag()`. It presses on the card's right edge, away from the name link, and glides in steps. The pipeline and dashboard specs use a 1440×1200 viewport.
- The stage colors fail the palette checks for color-blind readers and for small marks on white: Coral and Marigold are close, and Sea Mist reads as grey. The brand fixes those colors, so the charts never rely on color alone: the funnel names each column, every chart has a tooltip, and every chart panel has a Table view.
- `dashboard.spec.ts` already checks that no page logs an error or a warning. Phase 4's console check can build on it.

What Phase 3 built:

- Pipeline: the strip and totals, six columns with Won and Lost set apart, cards and smaller closed cards, late tags, a striped "Drop here" marker, "+ Add deal" on every column, and totals that change on drop.
- Dashboard: the revenue line chart with the current month dashed "to date" and the best month labelled, the deals-won bar chart, and the funnel with "% kept". `lib/ticks.ts` picks round axis steps.

### Phase 4: Polish and the real run-through (done)

Build:

- Compare every screen side by side with mockup B and `docs/BRAND.md`; fix spacing, type, colors, text shades for Sea Green and Marigold, empty states, and tone.
- Clear every browser console error and warning.
- Make sure the app works with no internet connection (fonts bundled, no CDN calls).
- Final `docs/STATUS.md`: how to run, how to reset, how to test.

Done when: the manual run-through below is complete with no console errors, and `npm test` is green from a fresh clone.

What Phase 4 did:

- Recent activity now reads as mockup B does ("Call with Dana Okafor" over what was said, "Note on Site tracking" over the note), from `lib/describe.ts`. The grey line under follow-ups and activity is one line, cut with an ellipsis.
- The top bar sits on a soft shadow instead of a hairline, since `docs/BRAND.md` avoids single-line borders at the top of the page. Leftover placeholder styles are gone, and the page summaries say "1 lead", not "1 leads".
- The e2e `test` fixture fails on console warnings as well as errors, so every action in the suite is checked. `offline.spec.ts` blocks every request that leaves the computer and checks the three brand fonts still load.
- Fresh clone: the repo's files were copied to an empty folder outside OneDrive, then `npm ci` and `npm test` passed there. With `npm run dev` from that folder, every section and action was used in Chrome: adding, searching, sorting, filtering and editing in each table; "+ New deal"; logging and editing a call with a follow-up; dragging a deal through Proposal and Negotiation to Won; ticking the follow-up done on the dashboard; deleting an organization (its contacts and deals kept and unlinked) and a note. The console showed no errors or warnings. After a restart every change was still there, and `npm run seed` reset it all.

## Risks

| Risk | What we do about it |
|---|---|
| **SQLite in OneDrive.** Sync can lock the file mid-write. | The database lives in `backend/data/`, git ignores it, and tests use the OS temp folder. STATUS.md says to pause sync or move the repo if errors appear. |
| **Drag and drop is the hardest part.** dnd-kit across several sortable columns, dropping into an empty column, and keeping the dropped position are easy to get subtly wrong. | Follow dnd-kit's multiple-containers pattern. The backend stores integer positions and renumbers the source and target columns on each move in one transaction. `pipeline.ts` owns the reorder logic, so it's unit tested. |
| **Playwright and dnd-kit.** `dragTo()` often doesn't trigger dnd-kit's pointer sensor. | One drag helper in `e2e/helpers.ts` that uses `mouse.down`, `mouse.move` in steps, then `mouse.up`. Built and checked first in Phase 3. |
| **Totals must change on drop, not after a reload.** | Optimistic update in TanStack Query, rolled back if the move fails, then refetch. |
| **Two ways to change a stage** (the form and the board) could log differently. | Both go through `change_stage()`. Tests cover both paths. |
| **The funnel's meaning.** A deal dragged from New straight to Proposal never "reached" Qualified in its history. | A deal counts at every stage up to the furthest one in its history, so the funnel never goes up. Lost deals count up to the stage they were lost from. The funnel has five columns (New to Won); Lost is not a step in it. Check this reading against intent before building it. |
| **"Today" and time zones.** Late, overdue and "this month" depend on today's date. | Server and browser run on the same machine, so both use local time. Backend logic takes `today` as an argument, so tests fix the date. Dates are stored as ISO dates; activity times as local ISO datetimes. |
| **Sample data relative to today** can drift into odd states (a "late" deal that isn't late, empty months). | `test_seed.py` checks the counts and the shapes the spec asks for, on the day it runs. |
| **Cross-platform commands.** Path and env var syntax differ on Windows. | Scripts use no shell-specific syntax. Env vars for tests are set by Playwright's `webServer.env`, not in npm scripts. |
| **Prerequisites.** A non-technical user needs Node and uv; e2e tests need Chrome. | STATUS.md lists them with install links. |
| **Scope creep** into things the intent rules out. | Anything on the "Not in the MVP" list is refused, not half-built. |

## Proof

### Backend unit tests (pytest)

Each runs against a fresh temporary database.

- **Organizations:** create, list, get with its contacts and deals, update, delete. Name is required. Deleting keeps its contacts and deals and clears their organization. `delete-impact` returns the right counts.
- **Contacts:** a new contact starts as a lead. Status must be lead, qualified or customer. Get includes organization, deals and timeline. Deleting keeps its deals and clears their main contact, and deletes its activities.
- **Deals:** a new deal takes its stage's probability. A probability set by hand is kept on other edits. Changing stage through the edit form logs a stage change and resets probability. Deleting removes its activities and stage changes. Get includes organization, contact and timeline.
- **Move:** moving to another column changes stage, resets probability and logs "from → to". Moving within a column only changes order, with no log entry. Positions in the source and target columns stay 0..n with no gaps. Moving into Won sets 100% and today's close date; into Lost sets 0%. Moving out of Won or Lost reopens with that stage's probability. Dropping into an empty column works.
- **Activities:** needs exactly one of contact or deal (both or neither is rejected). Create, edit, delete, mark done. Timelines are newest first and mix activities and stage changes. A contact's timeline includes activities and stage changes of the deals it's the main contact on.
- **Dashboard,** with a fixed `today` and known data: expected revenue, open pipeline value, revenue won this month, open value by stage, revenue and deals won for each of the last 12 months, funnel values per stage, overdue and next-7-days follow-ups (done ones excluded), last 10 recent activity entries including stage changes. Winning a deal and adding a follow-up change the right figures.
- **Seed:** about 12 organizations across 6 industries, about 40 contacts in all three statuses, about 45 deals in every stage, 4 or 5 late deals, won deals spread over past months, follow-ups both overdue and due this week. Running it twice gives a clean reset, not duplicates.

### Frontend unit tests (Vitest)

- **format:** `$12,500 USD`, zero and large amounts, short chart values (`$1.2M`, `$850K`), `Dec 10, 2026`.
- **status:** a deal is late only when open and its close date is before today (not on today, not when Won or Lost). A follow-up is overdue before today and not done, upcoming within 7 days, and neither when done.
- **pipeline:** column totals and expected value; board totals count open deals only; applying a move between and within columns gives the right order and stage, matching what the backend will do.

### End-to-end tests (Playwright, in Chrome)

Each test resets the test database first.

- **tables.spec:** for organizations, contacts and deals: add a record, find it by search, sort by a column both ways, edit it, delete it after the confirm dialog, and check each change after a refresh. Filter contacts by status. A late deal shows its "Late" tag.
- **records.spec:** delete an organization and see its contacts and deals kept and unlinked; the dialog showed the right counts. Delete a contact and see its deal kept without a main contact. Record pages show their linked records.
- **activities.spec:** log a call with a follow-up date on a contact, see it at the top of its timeline and on the dashboard's follow-ups, mark it done, see it leave the dashboard. Edit and delete an activity.
- **pipeline.spec:** drag a card to another column; the board and column totals change before any reload; the deal's page shows the stage change; the deals table shows the new stage and probability. Drag a card higher in its own column, refresh, it stays there. Drag into Won and see 100%; into Lost and see 0%. Add a deal with a column's "+" and see it in that stage. A late card shows its tag.
- **dashboard.spec:** note revenue won this month, drag a deal into Won, return to the dashboard, see the figure go up by the deal's value and the stage change in recent activity. The line chart, bar chart and funnel render. No console errors on any page.

### Manual run-through (intent, criterion 8)

Before calling it done, start it with `npm run dev` from a fresh clone, open it in Chrome, and use every section and every action above the way a salesperson would. Check each screen by eye against mockup B, keep the console open throughout, then restart the app and check every change is still there, and run `npm run seed` to confirm the reset.
