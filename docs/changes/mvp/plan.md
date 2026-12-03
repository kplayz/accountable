# Plan: building the Accountable MVP

This plan says how to build what `docs/spec.md` describes. The spec holds the requirements and the design. This file lists the files, the order of work, the risks and the tests. Section numbers such as "3.4" and rule numbers such as "R12" point to the spec. If the build shows the spec is wrong or missing something, fix the spec first, then carry on.

Ground rules for the build:

- Work through the phases in order. Each phase ends with a check. Don't start the next phase until that check passes.
- Write each step's tests as part of the step, and run them before moving on.
- Leave the commits to the project owner. The end of each phase is a good place for one.
- Python goes through uv: `uv add` and `uv run`, never pip or a bare `python`.
- No emojis in code, logs or test names.
- `docs/mockups/d-chosen.html` is the visual reference. Its CSS gives the sizes and spacing, and `docs/mockups/kit.js` gives the chart geometry.

## 1. Files that change

Everything is new except `.gitignore` and `docs/STATUS.md`.

### Repo root

| File | What it holds |
|---|---|
| `package.json` | `workspaces: ["frontend"]`, `engines.node: ">=24"`, the scripts below, and dev dependencies `concurrently`, `wait-on`, `@playwright/test` and `@axe-core/playwright` |
| `package-lock.json` | written by npm |
| `pyproject.toml` | project `accountable`, `requires-python = "==3.12.*"`. Dependencies: `fastapi`, `uvicorn`, `sqlalchemy` 2.x. Dev group: `pytest`, `httpx`. `[tool.pytest.ini_options]` with `testpaths = ["backend/tests"]` and `pythonpath = ["."]` |
| `uv.lock` | written by uv |
| `.python-version` | `3.12`, so uv fetches Python 3.12 if the computer doesn't have it |
| `.gitignore` | add `data/` and `e2e/.tmp/` |
| `docs/STATUS.md` | an "Install and run" section written for someone non-technical (3.9), and where the build is |

Root scripts:

| Script | Runs |
|---|---|
| `postinstall` | `uv sync`, so `npm install` also installs the Python packages |
| `dev` | `concurrently --kill-others --names api,web "npm:dev:api" "npm:dev:web"` |
| `dev:api` | `uv run uvicorn backend.main:app --host 127.0.0.1 --port 8000` |
| `dev:web` | `wait-on http-get://127.0.0.1:8000/api/health && npm run dev -w frontend -- --open`. `http-get` because plain `http` makes `wait-on` send HEAD, which the health route answers with 405 |
| `test` | `concurrently --max-processes 1 --timings --names web,api,e2e "npm:test:web" "npm:test:api" "npm:test:e2e"`: one suite after another, all three even if one fails, then a table of each suite's exit code; it exits non-zero if any failed |
| `test:web` | `npm test -w frontend`: type check, then Vitest |
| `test:api` | `uv run pytest` |
| `test:e2e` | `playwright test -c e2e/playwright.config.ts` |
| `seed` | `uv run python -m backend.seed` |

No script sets an environment variable inline, because `NAME=value command` fails on Windows. The tests pass variables through Playwright's and pytest's own settings. `npm run dev` runs uvicorn without `--reload`, because on Windows the reloader's child process can outlive Ctrl+C and keep port 8000 busy.

### Backend (`backend/`)

| File | What it holds |
|---|---|
| `__init__.py` | empty; makes `backend` a package |
| `settings.py` | `db_path()`: `ACCOUNTABLE_DB`, or `data/accountable.db` under the repo root, worked out from this file's location and not the working folder. It only works out the path; `make_engine` makes the folder when the database is opened. `today()`: the computer's date, or `ACCOUNTABLE_TODAY` (`YYYY-MM-DD`) when it's set, which only the tests do |
| `db.py` | `make_engine(path)`: SQLite, with `PRAGMA foreign_keys=ON`, `journal_mode=WAL` and a 5-second busy timeout on every connection, and the database's folder if it's missing. Also the four `Table`s with the columns, checks, cascades and indexes in 3.3, `utcnow()`, and a FastAPI dependency that gives each request one connection inside one transaction. A request that changes data starts its transaction with `BEGIN IMMEDIATE`, so two saves at once queue for the busy timeout instead of one failing with "database is locked"; reads start with a plain `BEGIN`, so they still run side by side |
| `rules.py` | the stages, open stages and usual probabilities (R1, R2). `advance_furthest`. `change_stage(conn, deal, to_stage, probability=None)`, which applies R3, R5 and R6 and moves `furthest_stage` forward; create, edit and move all call it. `place(conn, deal_id, stage, before_id or "top")` for R9 and R10. `drop_main_contact_elsewhere` for R12. The delete-impact counts for R13 |
| `timeline.py` | the timeline queries for a deal, a contact and an organization (R18 to R21), shared by the routers and the dashboard |
| `schemas.py` | Pydantic models: create, edit (every field optional) and output for each record, plus `MoveIn`, `TimelineEntry`, `DeleteImpact` and `Dashboard`. Names are trimmed and 1 to 200 characters. Email must match `^[^@\s]+@[^@\s]+\.[^@\s]+$`. A website gets `https://` when it has no scheme. Value is 0 to 100,000,000 and probability 0 to 100. The fields that 2.1 marks as required are required. A new contact is a lead unless another status is sent. An activity's "when" is now unless it's sent. "Done" can only be set on an activity that has a follow-up date. Also `field_error(field, message)`, so the backend's own 422s have the same shape as FastAPI's (`detail: [{loc, msg}]`) |
| `main.py` | `create_app(db_path=None)` makes the engine and creates any missing tables. If the `organizations` table didn't exist before, the database is new, so it fills it with the sample data. It never decides by whether the tables are empty. The tables and the sample data go in one transaction, so a first start that stops halfway leaves nothing behind. It answers only requests addressed to 127.0.0.1 or localhost (Q7), mounts the routers under `/api` and adds `GET /api/health`. `app = create_app()` is for uvicorn |
| `api/__init__.py` | empty |
| `api/organizations.py`, `api/contacts.py`, `api/deals.py`, `api/activities.py`, `api/dashboard.py` | the routes in 3.4, one module per kind of record |
| `seed.py` | `build(conn, today)` writes the sample data in 3.8, using `random.Random(2026)`. `reset(engine, today)` drops and recreates the tables, then calls `build` in one transaction, which starts with `BEGIN IMMEDIATE` like the app's saves, so a save made while the seed runs waits its turn instead of failing the seed. `python -m backend.seed` runs `reset` on `db_path()` and prints one line, such as "Sample data loaded: 30 organizations, 90 contacts, 70 deals, 300 activities." |
| `tests/__init__.py` | empty, so `backend.tests.fullsize` can be run as a module |
| `tests/conftest.py` | a temporary database for each test, `ACCOUNTABLE_TODAY=2026-12-03`, a FastAPI `TestClient` addressed to `http://127.0.0.1`, and small factories: `make_org`, `make_contact`, `make_deal`, `log_activity`. It stops the run if the database path would be `data/accountable.db` |
| `tests/fullsize.py` | builds the full-size data set in Q3 with bulk inserts: 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities. `test_speed.py` uses it. `uv run python -m backend.tests.fullsize` loads it into the database that `ACCOUNTABLE_DB` names, for `speed.spec.ts` |
| `tests/test_*.py` | listed under Proof |

The routes are plain `def` functions. SQLAlchemy Core is synchronous, and FastAPI runs plain functions in its thread pool.

What the API sends back, which the frontend depends on:

- **Deal:** `id, name, organization {id, name}, main_contact {id, name} or null, stage, value, probability, close_date, position, furthest_stage`.
- **Contact:** `id, name, email, phone, job_title, organization {id, name} or null, status`. A single contact also has `main_contact_deals [{id, name, organization_id}]`, which the edit dialog uses for the R12 warning.
- **Organization:** `id, name, website, industry, notes, contact_count, open_deal_count`. A single organization also has its `contacts` and `deals`.
- **Timeline entry:** `id, kind, description, occurred_at, follow_up_date, follow_up_done, contact {id, name} or null, deal {id, name} or null, from_stage, to_stage`. Kinds `stage_change` and `became_customer` are the automatic ones.
- **Delete impact:** for an organization `{deals, activities, contacts_kept}`, for a contact `{activities, deals_kept}`, for a deal `{activities}`.
- **Dashboard:**
  - `open {value, count}` and `expected`
  - `won_this_month {value, count}` and `won_last_month {value, count}`
  - `win_rate {won, lost}`; the frontend shows "No closed deals yet" when both are 0
  - `months [{month: "2026-01", revenue, deals}]`: 12 months, oldest first, with empty months as 0
  - `funnel [{stage, value, count}]`: 5 stages
  - `follow_ups {overdue, coming_up}` and `recent`: timeline entries

`occurred_at`, `created_at` and `updated_at` are stored and sent as UTC in ISO 8601 with a `Z`, and the frontend shows them in local time. `close_date` and `follow_up_date` are plain calendar dates, `YYYY-MM-DD`, with no time zone.

### Frontend (`frontend/`)

Setup:

| File | What it holds |
|---|---|
| `package.json` | scripts `dev: vite`, `build: tsc -b && vite build`, `typecheck: tsc -b`, `test: npm run typecheck && vitest run`. The libraries in 3.5: React 19, React Router 7, TanStack Query and Table, Recharts, `@dnd-kit/core`, `@dnd-kit/sortable` and `@dnd-kit/utilities`, cmdk, React Hook Form with `@hookform/resolvers` and Zod, Sonner, date-fns, `lucide-react`, Tailwind CSS 4 with `@tailwindcss/vite`, and shadcn/ui's Radix packages and helpers. Fonts: `@fontsource-variable/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource-variable/jetbrains-mono`. Dev: Vite, `@vitejs/plugin-react`, TypeScript, Vitest, jsdom and Testing Library (`react`, `user-event`, `jest-dom`) |
| `vite.config.ts` | the React and Tailwind plugins and the `@` alias for `src`. Server: host `127.0.0.1`, port 5173, and `/api` proxied to `http://127.0.0.1:${ACCOUNTABLE_API_PORT or 8000}`. `optimizeDeps.include` lists the large libraries and `server.warmup` covers `src/main.tsx`, so the dev server doesn't reload the page in the middle of a test. Vitest settings: jsdom, the setup file, and `TZ=America/Los_Angeles`, so a date that slips by a day shows up in the tests |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | strict, with the `@/*` path |
| `components.json` | shadcn/ui settings |
| `index.html` | title "Accountable", `lang="en"`, the favicon |
| `public/favicon.svg` | a Midnight "A". Without it, the browser's request for a favicon puts a 404 in the console |

`src/`:

| File or folder | What it holds |
|---|---|
| `main.tsx` | the Fontsource imports, the styles, `QueryClientProvider`, `RouterProvider` and Sonner's `Toaster` |
| `styles/index.css` | the Tailwind import, and `@theme` tokens from 3.6: colors, text shades, stage and status colors, fonts and corner sizes |
| `app/router.tsx` | the routes in 2.3, with `NotFoundPage` for any other address |
| `app/Layout.tsx`, `app/Sidebar.tsx` | the 224px Midnight sidebar with the wordmark and five links, and the main area with 32px padding |
| `api/client.ts` | a `fetch` wrapper: JSON in and out, and an `ApiError` carrying the status and the messages for each field |
| `api/types.ts` | TypeScript types for the API's output, as listed above |
| `api/organizations.ts`, `contacts.ts`, `deals.ts`, `activities.ts`, `dashboard.ts` | TanStack Query hooks. Every change reloads every query once it's saved, so no screen shows stale data. The board's move also updates the cached deals first |
| `lib/money.ts` | `$125,000`, and the short forms `$50k` and `$1.2M` |
| `lib/dates.ts` | `todayISO()`; `parseDay()`, which reads `YYYY-MM-DD` as a local date; the formats `Dec 3, 2026` and `2:15 PM`; `isLate` (R7); `inBoardWindow` (R8); `followUpState` (R22) |
| `lib/stages.ts` | stages, their usual probabilities, open or closed, their colors and heading colors; statuses and their colors |
| `lib/board.ts` | `columnDeals`, `boardTotals` and `columnTotals`, with expected revenue rounded once on the total as the backend does; `applyMove`, the move as it shows before it's saved; `beforeIdAfterDrop` |
| `lib/closeDate.ts` | `closeDateQuestion(fromStage, toStage, closeDate, today)`: null, or the dialog's text, its two buttons, and the 30-day note when it applies |
| `lib/deleteImpact.ts` | the delete sentences in 3.6, handling one, many and none |
| `lib/mainContact.ts` | the R12 warning, such as "Dana Reyes will be removed as main contact from 2 deals at Harbor Health." |
| `lib/search.ts` | a match on the text of the shown columns, ignoring case |
| `lib/website.ts` | adds `https://`, and shows the address without it |
| `lib/schemas.ts` | Zod schemas for the four forms, with the backend's limits |
| `lib/utils.ts` | shadcn's `cn` |
| `components/ui/` | shadcn/ui components restyled to the brand: button, input, textarea, label, select, dialog, alert-dialog, popover, command, checkbox, tooltip, sonner. Buttons and inputs have 10px corners. Inputs are filled with the page grey and have no border. Focus shows as a 2px Cerulean ring. The delete button is the darker Raspberry with white text (3.6) |
| `components/` | `DataTable`, `RecordLink` (the link that every record name uses, on every screen, except the organization on a pipeline card, which sits inside the card's own link), `RecordPicker` (cmdk in a popover, for choosing an organization or a contact), `OrganizationDialog`, `ContactDialog`, `DealDialog`, `ConfirmDelete`, `Timeline`, `ActivityForm`, `StatusFilter`, `StagePill`, `StatusPill`, `LateLabel`, `Money`, `DateText`, `Panel`, `PageHeader`, `EmptyState` |
| `pages/` | `DashboardPage`, `OrganizationsPage`, `OrganizationPage`, `ContactsPage`, `ContactPage`, `DealsPage`, `DealPage`, `PipelinePage`, `NotFoundPage` |
| `pages/dashboard/` | `Figures`, `RevenueChart` (a Recharts area chart), `WonChart` (a Recharts bar chart), `Funnel`, `FollowUps`, `RecentActivity` |
| `pages/pipeline/` | `Board` (the dnd-kit context, its sensors and the columns' order while dragging), `Column`, `DealCard`, `CloseDateDialog` |
| `test/setup.ts` | the jest-dom matchers |
| `**/*.test.ts`, `**/*.test.tsx` | listed under Proof |

### End-to-end (`e2e/`)

| File | What it holds |
|---|---|
| `playwright.config.ts` | Chrome (`channel: "chrome"`), one worker, a 1440 × 900 window, and traces kept on failure. Two web servers, both with `reuseExistingServer: false`. The backend runs on 127.0.0.1:8100 with `ACCOUNTABLE_DB` set to an absolute path to `e2e/.tmp/accountable-e2e.db`, and its command is `uv run python -m backend.seed && uv run uvicorn backend.main:app --host 127.0.0.1 --port 8100`. Vite runs on 127.0.0.1:5180 with `--strictPort` and `ACCOUNTABLE_API_PORT=8100` |
| `fixtures.ts` | extends Playwright's `test`. Before each test, it resets the e2e database by running `npm run seed` with `ACCOUNTABLE_DB` set. It fails the test on any console error or warning or uncaught page error. It also fails the test on any request to an address other than 127.0.0.1 or localhost (Q1). It stops the run if `ACCOUNTABLE_DB` points at `data/accountable.db` |
| `helpers.ts` | `dragCard`: press, move a few pixels past dnd-kit's activation distance, glide to the target, release. Also shortcuts that read results through the API, and date helpers |
| `*.spec.ts` | listed under Proof |

### Not changed

`README.md`, `AGENTS.md` (the Test stage adds `npm test` to it), `docs/intent.md`, `docs/mockups/` and `course/` stay as they are. `docs/spec.md` changes only if the build finds a gap in it.

## 2. Order of work

There are eight phases. Phases 0 to 2 build the backend and the sample data, phases 3 to 6 build the screens, and phase 7 finishes and checks the whole app.

### Phase 0: a skeleton that runs and tests

1. **Python project.** Run `uv init --bare`, `uv python pin 3.12`, `uv add fastapi uvicorn sqlalchemy` and `uv add --dev pytest httpx`, then add the pytest settings.
2. **Root `package.json`.** Write it by hand with the scripts above, then run `npm install -D concurrently wait-on @playwright/test @axe-core/playwright`. Add `data/` and `e2e/.tmp/` to `.gitignore`.
3. **Frontend.**
   - Create `frontend/` from create-vite's `react-ts` template. If the tool asks questions, use its non-interactive options or write the few files by hand.
   - Add the libraries, Tailwind with `@tailwindcss/vite`, and the Fontsource packages.
   - Set up shadcn/ui (`npx shadcn@latest init`, then `add` the components listed above), using its non-interactive options.
4. **Backend shell.** `settings.py`, `db.py` with only the engine for now, and `main.py` with `create_app` and `GET /api/health`.
5. **App shell.**
   - The brand tokens in `styles/index.css`, and the favicon.
   - `Layout` and `Sidebar` (3.6). The sidebar has the wordmark and the five sections with Lucide icons, and the active section sits on a Sea Green pill with Midnight text.
   - An empty page for each of the five sections, and `NotFoundPage`.
6. **Test setup.**
   - Vitest with its setup file and a first `money.test.ts`.
   - pytest with `conftest.py` and a test for `/api/health`.
   - Playwright with `fixtures.ts`, the config and a first `start.spec.ts`: the shell loads, the sidebar links work, and an unknown address shows "Page not found". The fixture's console and network checks are on from the start, so problems show up as soon as they appear.

**Check:**
- `npm install` works in a clean checkout.
- `npm run dev` opens the browser on the dashboard shell at `http://127.0.0.1:5173`, and Ctrl+C stops both servers.
- `npm test` runs all three test runners and passes.

### Phase 1: database, rules and API

1. **Tables.** Write the four tables in `db.py` exactly as 3.3 describes. On startup, a new database gets its tables. `test_startup.py`.
2. **Records.** Write the schemas and the create, read, edit and delete routes for organizations, contacts and deals, with validation and the counts on the organizations list. `test_records.py` and `test_validation.py`.
3. **Stages and order.**
   - `change_stage` and `furthest_stage` (R3 to R6).
   - Card order: `place` (R9, R10) and `POST /deals/{id}/move`.
     - Positions are whole numbers, 0 at the top. A move rewrites the positions of the column it lands in.
     - A `before_id` that isn't in the target column gets a 422.
   - The main contact rules (R11, R12).
   - Tests: `test_stages.py`, `test_moves.py`, `test_customers.py` and `test_main_contact.py`.
4. **Activities and timelines.**
   - The activity routes. Automatic entries get a 409 when someone tries to change or delete them (R17).
   - Clearing a follow-up date also clears "done".
   - `timeline.py`: entries newest first by `occurred_at`, then by `id` from newest to oldest (R21).
   - Tests: `test_activities.py` and `test_timelines.py`.
5. **Deleting.** The `/delete-impact` routes and the deletes, with the cascades doing the work (R13 to R16). `test_deletes.py`.
6. **Dashboard.** `GET /dashboard`, following 3.7 line by line. `test_dashboard.py`.

**Check:** `npm run test:api` passes. Every backend rule has a test, as the Proof tables show. R7, R8 and the board's side of R9 are tested in Vitest and the end-to-end tests.

### Phase 2: sample data

1. **Write `seed.py` to match 3.8.**
   - Fictional organizations and people, with `.example` websites.
   - Deal names that sound like projects and retainers, with values from $10,000 to $250,000 in steps of $500.
   - Each deal gets stage entries that show how it got to its stage, and a matching `furthest_stage`.
   - Each won deal's main contact is a customer, with a "Became a customer" entry.
   - About 300 notes, calls and emails. Exactly 5 follow-ups are overdue and 6 are coming up, and the others are done.
   - Exact counts that the dashboard and board depend on: 4 late open deals, 4 won and 3 lost in the last 30 days, and at least one deal won this month. On the 1st of a month, that deal closes today.
   - Each column starts in close date order.
2. **Hook it up.** `create_app` fills a new database, and `npm run seed` resets the data.
3. **Tests.** `test_seed.py`, then `test_speed.py`, whose own data builder makes the full-size data set in Q3.

**Check:**
- pytest passes, and `npm run seed` prints its summary.
- With `npm run dev` running, `/api/dashboard` shows a rising revenue line, a funnel that narrows, and both follow-up lists filled.

### Phase 3: frontend foundations

1. **Data.** `api/client.ts`, `api/types.ts` and the query hooks. A query that fails shows "Couldn't load deals. Try again." with a Try again button.
2. **`lib/` functions and their tests.** These come first, because the board, the tables and the dialogs all use them.
3. **Small shared pieces**, styled per 3.6:
   - `StagePill`, `StatusPill` and `LateLabel`: fully rounded, on a light tint of their color, with text in that color's darker shade.
   - `Money`, and every other number, in JetBrains Mono.
   - `DateText`.
   - `RecordLink`: every record name on every screen goes through it, so each one links to its record's page (2.3). The exception is the organization on a pipeline card: the whole card is a link to its deal, and a link can't contain another link.
   - `Panel`: white, with 16px corners and no outline or shadow.
   - `PageHeader`: the title and the page's main button.
   - `EmptyState`, with its line in Instrument Serif.
   - The shadcn/ui components, restyled as listed under Files that change.
4. **`DataTable`**, built on TanStack Table:
   - search through `lib/search.ts`, sorting by clicking headings, and 50 rows a page
   - the "No deals match "acme"." line, and rows that open the record when clicked
   - Edit and Delete buttons that don't also open the record
   - the record's name as a real link, so keyboard users can open it
   - search goes back to page 1
   - starts sorted by name, except Deals, which starts by close date with the soonest first
   - money and percentages right-aligned, in JetBrains Mono
   - no lines between rows: spacing, and a grey fill on hover
   - `DataTable.test.tsx`
5. **Dialogs.**
   - `RecordPicker`, then the three record dialogs: React Hook Form with the Zod schemas, with the server's 422 messages shown on their fields.
   - An edit sends only the fields that changed.
   - `ConfirmDelete` loads the delete impact and uses `lib/deleteImpact.ts`.
   - Component tests for `ConfirmDelete`, `StatusFilter` and `CloseDateDialog`. `CloseDateDialog` is built here and used in phase 5.

**Check:** `npm run test:web` passes.

### Phase 4: the record screens

Every record page has Edit and Delete in its header. Deleting a record from its own page goes back to that section's list.

1. **Organizations.**
   - The table, with the columns in 2.3 and "Add organization". The website is a link that opens in a new tab.
   - The organization page: details, notes, contacts with "Add contact", deals with "Add deal", and the timeline.
   - The industry field suggests industries already in use, through a `datalist`.
2. **Contacts.**
   - The table, with `StatusFilter`: All, Leads, Qualified and Customers, each with its count, and the choice kept in `?status=`.
   - "Add contact" starts with the status the filter is showing.
   - The contact page.
   - In `ContactDialog`, the organization can be left empty, for freelancers. As soon as the organization is changed, the dialog shows the R12 warning from `lib/mainContact.ts`, before saving.
3. **Deals.**
   - The table: late close dates in the darker Raspberry with "Late", sorted by close date by default.
   - The deal page, with its expected revenue.
   - In `DealDialog`, choosing a stage fills in its probability, and changing the organization clears the main contact. The contact picker only lists people at the chosen organization.
4. **Activity.**
   - `Timeline` and `ActivityForm` on the contact and deal pages, and the read-only timeline on the organization page.
   - An icon for each kind of entry. On contact and organization timelines, each entry says which contact or deal it's on.
   - A box to mark a follow-up done, shown in the alert color when it's overdue.
   - Edit and Delete appear only on notes, calls and emails, and Delete asks first.
   - A follow-up that's marked done can be marked not done again.
   - `ActivityForm` fills in "when" with the current date and time. `ActivityForm.test.tsx`.
5. **End-to-end tests:** `organizations.spec.ts`, `contacts.spec.ts`, `deals.spec.ts` and `activities.spec.ts`. In `activities.spec.ts`, stage changes go through the deal form until the board exists.

**Check:** these specs pass, and each screen has been looked at in the browser next to the mockup's style.

### Phase 5: the pipeline board

This is the riskiest phase (see Risks).

1. **The board without dragging.**
   - The header: the title, the three figures (open pipeline, expected revenue and open deals) and "Add deal", which opens `DealDialog` at New.
   - Six columns of equal width. Each column has, from the top:
     - a 42px heading with 12px corners, filled with its stage color as 3.6 describes, with the stage name and the number of deals
     - its total value, with the expected revenue on the next line, or "Last 30 days" for Won and Lost; Won and Lost count only the cards they show
     - "Add deal"
     - its cards
   - Compact cards with 10px corners, a small shadow and 6px between them. Each shows the name, organization, value and close date.
   - A late card has "Late" in its top right corner and its close date in the darker Raspberry.
   - Clicking a card opens the deal's page.
   - Won and Lost limited to the last 30 days.
   - When the window is narrow, the board scrolls sideways inside its own area.
2. **Dragging, with dnd-kit.**
   - Sensors: a pointer sensor that starts after 5px, so a click still opens the deal, and a keyboard sensor using `sortableKeyboardCoordinates`.
   - Each column is a `SortableContext` and also a droppable area, so an empty column still takes a drop.
   - A `DragOverlay` shows the lifted, slightly tilted card. Its old place fades, and a grey slot shows where it will land.
   - While a card is being dragged, the board keeps its own copy of the columns and ignores reloaded data until the drop.
   - On drop:
     - work out `before_id`
     - cancel any deal queries still loading
     - apply `applyMove` to the cache, so every figure changes at once
     - save
   - If the save fails, put the cache back and show "Couldn't move the deal. Try again."
   - The screen reader announcements name the deal, the stage and the place.
3. **The close date question.** After a drop in Won or Lost from another column, `CloseDateDialog` asks about the close date. "Set to …" saves the new close date, and "Keep …" or closing the dialog does nothing more.
4. **Add deal in a column.** It opens `DealDialog` set to that column's stage, and the new card appears at the top of the column.
5. **End-to-end tests:** `pipeline.spec.ts`.

**Check:** `npx playwright test pipeline --repeat-each 3 -c e2e/playwright.config.ts` passes every time, so the dragging is shown not to be flaky.

### Phase 6: the dashboard

The layout follows 3.6:
- the title with today's date under it
- the four figures
- the revenue chart across the full width
- three columns: the funnel above the bar chart, then follow-ups, then recent activity

The line and bar charts follow the general chart rules in 3.6:
- the brand fonts
- light horizontal grid lines only, with no frame
- 12px axis labels in ink-muted
- short money amounts on the axes
- white tooltips with the full amounts

1. **Header and figures.** The title, today's date in Instrument Serif, and the four figures (3.7), with short amounts and the full amount on hover.
2. **Revenue chart.** A Recharts area chart across the full width:
   - a 2px Sea Green line over a flat, light Sea Green fill with no gradient, with points on hover
   - labels only on the best month and on the current month ("So far")
   - a tooltip with the full amount
3. **Deals won chart.** Recharts bars at most 24px wide, with 4px rounded tops. The current month's bar is lighter, and only the best and current months have numbers.
4. **Funnel.** Recharts `FunnelChart` with `lastShapeType="rectangle"`, and a custom shape that leaves the 3px gaps.
   - Beside the funnel, the compact two-line labels from the mockup: the stage, its share of the stage before, its value and its number of deals.
   - A note under it explains the percentages.
   - If Recharts can't give the gaps and the label layout, draw the five bands as a small SVG inside `Funnel.tsx`, following `funnelTaperCompact` in `kit.js`.
5. **Lists.** `FollowUps`, as Overdue and Coming up. Each item shows its description, a link to its contact or deal, its date and a box to mark it done. Then `RecentActivity`.
6. **End-to-end tests:** `dashboard.spec.ts`.

**Check:** the spec passes, and a screenshot of the dashboard holds up next to `docs/mockups/d-chosen.png`.

### Phase 7: finish and check

1. **Remaining tests.** Write `reset.spec.ts`, `speed.spec.ts`, `screens.spec.ts` and `accessibility.spec.ts`, and fix what they find.
2. **`docs/STATUS.md`.** Add "Install and run" in plain words:
   - what to install first: Node.js 24 or later, uv, and Chrome or Edge
   - `npm install` once, then `npm run dev`
   - `npm run seed` to start again
   - `npm test`
3. **Full test run.** Delete `data/`, then run `npm test` twice in a row. Both runs pass.
4. **Fresh copy.** Clone the repo into a temporary folder, run `npm install` and `npm run dev`, and check that it lands on the dashboard with sample data. This proves the instructions work on a clean copy.
5. **Use it like a salesperson.** Start `npm run dev` and use the app in Chrome through the Playwright MCP, covering every section and every action in success criteria 1 to 7.
   - Look at each screen, compare the dashboard and the pipeline with `d-chosen.png`, and check the console.
   - Fix what turns up, then run the tests again.
   - Open the app once in Edge by hand.
6. **Check the traceability matrix.** Go through the matrix at the end of this plan, row by row. For each requirement, confirm it's built where the matrix says and that its tests pass.
7. **Update `docs/STATUS.md`.** Build done, next is the Test stage. The owner's own walk-through and sign-off (criterion 8) happen there.

**Check:** `npm test` passes, the walk-through leaves nothing to fix, every row of the matrix is confirmed, and STATUS.md is up to date.

## 3. Risks

Ranked from the most likely to hurt.

1. **Dragging on the board.** This is the riskiest step.
   - What can go wrong:
     - Moving cards between dnd-kit columns is easy to get subtly wrong: the card snaps back, drops into the wrong place, or can't drop into an empty column.
     - A click can be mistaken for a drag.
     - Data that reloads in the middle of a drag throws the board out.
   - Mitigation:
     - Follow dnd-kit's own multiple-containers pattern, with a droppable area for every column and a 5px start distance.
     - Hold a local copy of the columns while dragging.
     - Keep the move logic in `lib/board.ts`, where unit tests cover it.
     - Test it with both the mouse and the keyboard, and repeat the spec three times.
2. **Card order with hidden Won and Lost cards.** The board hides closed deals older than 30 days, but they keep their places in the column. That's why the move API takes `before_id` and not a position number. Moving to the bottom (`before_id` null) puts the card below the hidden ones too. Tests cover both cases in pytest and in `board.test.ts`.
3. **Dates that slip by a day.** `new Date("2026-12-03")` is midnight UTC, which is still Dec 2 in the Americas. Read calendar dates only through `parseDay()`, show times in local time, and compare calendar dates as `YYYY-MM-DD` strings. Vitest runs in a time zone west of UTC so this shows up in tests. The backend's `today()` and the browser's use the same computer clock (R24).
4. **Figures that disagree.** Expected revenue is worked out in Python for the dashboard and in TypeScript for the board. Both round once, on the total. The stage probabilities are written in both languages, and each side has a test that checks them against R2. The dashboard spec checks the screen against figures computed from the API.
5. **Filling an emptied database with sample data.** If startup seeded whenever the tables were empty, a user who deleted everything would get the sample data back on restart. Startup seeds only when the tables didn't exist. `test_startup.py` checks this.
6. **SQLite ignores foreign keys unless told.** Without `PRAGMA foreign_keys=ON` on every connection, none of the cascades in R14 to R16 happen, with no error. `db.py` sets it on every connection, and `test_deletes.py` checks the pragma and each cascade.
7. **Sample data on awkward dates.** Sample data is dated from today, so the 1st of a month, January and leap days could break "won this month" or the 30-day counts. `test_seed.py` builds the data for several days, including 2027-01-01, 2026-07-31 and 2028-02-29, and checks the exact counts each time.
8. **Console noise.** Every console warning fails an end-to-end test, and some come from libraries:
   - Radix dialogs without a description
   - Recharts drawing into a box with no size
   - React key warnings
   - a missing favicon

   Fix each one where it comes from. Don't filter it out. The fixture is on from phase 0, so warnings turn up one at a time.
9. **Windows.**
   - Node may look up `localhost` as `::1` while uvicorn listens on 127.0.0.1. So the Vite proxy, `wait-on` and Playwright all use `127.0.0.1`.
   - Paths go through `pathlib` and `path.resolve`.
   - Scripts don't set environment variables inline.
   - `concurrently --kill-others`, with no reloader, stops both servers on Ctrl+C.
10. **Flaky end-to-end tests.**
    - Vite can reload the page when it finds a new dependency, so its config lists them up front.
    - The tests share one database, so each test starts from fresh sample data, with one worker.
    - Tests wait for what's on screen, never for a fixed time.
11. **Table changes during the build.** `create_all` doesn't change tables that already exist. After changing a table, run `npm run seed`, which drops and recreates the tables, or delete `data/accountable.db`.
12. **Brand colors in charts.** The palette is light on white, and Marigold and Coral are close. Every funnel band and highlighted point has a text label, all text uses the darker text shades, and color is never the only signal (3.6). The axe checks cover text contrast.
13. **Setup tools that ask questions.** create-vite and the shadcn CLI can stop to ask questions. Use their non-interactive options, or write the files by hand. shadcn/ui's components are plain source files, so they can be copied in.
14. **Speed at full size.** With 2,000 contacts in the browser, paging keeps the page small. Timelines rely on the indexes in 3.3. `test_speed.py` holds every request under a budget at the Q3 size, and `speed.spec.ts` times each screen in the browser at that size.
15. **Adding things that are out of scope.** The list of things "Not in the MVP" in the intent stays out, even where it would be easy to add, such as dark mode. A few small additions the spec doesn't list:
    - `GET /api/health`, for `wait-on` and Playwright
    - the files `backend/timeline.py`, `backend/tests/fullsize.py` and `frontend/public/favicon.svg`

Nothing that exists today can break, because this is new code. The only shared files that change are `.gitignore` and `docs/STATUS.md`.

## 4. Proof

`npm test` runs all three groups below and fails if any test fails. Each test is written in the step that builds what it checks.

### Frontend unit tests (Vitest, `frontend/src/`)

| Test file | Proves |
|---|---|
| `lib/money.test.ts` | `$125,000`, `$0`, `$10,500`; short forms `$950`, `$50k`, `$1.2M` |
| `lib/dates.test.ts` | `Dec 3, 2026` and `2:15 PM`; `parseDay` doesn't slip a day west of UTC; `isLate` for R7 (open and yesterday is late, today isn't, won is never late); `inBoardWindow` for R8 (30 days ago shows, 31 days ago doesn't, future dates show); `followUpState` for R22 (yesterday is overdue, today and today + 7 are coming up, today + 8 is neither, done is neither) |
| `lib/stages.test.ts` | R1 and R2: the order of the stages, their usual probabilities and which are open; each stage and status has its color |
| `lib/board.test.ts` | `columnDeals` filters and sorts by position; header and column figures, with expected revenue rounded once; Won and Lost figures count only the cards they show; `applyMove` across columns (stage and probability change), within a column (only the place changes), to the bottom, and into a column with hidden cards; `beforeIdAfterDrop` for the top, middle and bottom |
| `lib/closeDate.test.ts` | asks after a drop from Proposal into Won or Lost when the close date isn't today; doesn't ask when it's already today or when a card moves within Won; the button text "Set to Dec 3, 2026" and "Keep Oct 2, 2026"; the "takes the deal off the board" note only when the date is more than 30 days ago |
| `lib/deleteImpact.test.ts` | the exact sentences in 3.6 for an organization, a contact and a deal, with one, many and none |
| `lib/mainContact.test.ts` | the R12 warning for one deal and for several, and no warning when the contact isn't main contact on any deal there |
| `lib/search.test.ts` | matches any shown column, ignoring case; no match gives no rows |
| `lib/website.test.ts` | adds `https://` and keeps an existing scheme |
| `lib/schemas.test.ts` | a deal needs an organization; email shape; value and probability ranges; names up to 200 characters |
| `components/ConfirmDelete.test.tsx` | shows the sentence from the delete impact; Delete calls the API; Cancel doesn't |
| `components/DataTable.test.tsx` | starts sorted by the given column; a click on a heading sorts and a second click reverses; search filters as you type and goes back to page 1; 50 rows a page with page controls; the "No … match" line; a row click opens the record, and Edit and Delete don't |
| `components/ActivityForm.test.tsx` | "when" starts at the current date and time; type and description are required; the follow-up date is optional |
| `components/StatusFilter.test.tsx` | the count on each choice; choosing one sets `?status=`; "Add contact" starts with that status |
| `pages/pipeline/CloseDateDialog.test.tsx` | shows both dates on the buttons; "Set to …" saves today's date; "Keep …" and closing the dialog save nothing |

### Backend unit tests (pytest, `backend/tests/`)

Each test gets a temporary database and a fixed today of 2026-12-03, unless it sets another.

| Test file | Proves |
|---|---|
| `test_startup.py` | a new database file gets its tables and the sample data; an existing database that's been emptied isn't filled again; data is still there after a new app starts on the same file (restart); a first start that stops while loading the sample data leaves nothing behind, so the next start fills it; the default path is `data/accountable.db` under the repo root; foreign keys are on; the indexes in 3.3 exist; two saves sent at the same moment both succeed; requests addressed to 127.0.0.1 or localhost are answered and any other host gets 400 (Q7) |
| `test_records.py` | create, read, edit and delete for organizations, contacts and deals; the organizations list's contact and open deal counts; deals come with organization and contact names; `?status=` filters contacts; a new contact is a lead unless a status is given; `created_at` and `updated_at` are set, and `updated_at` changes on every edit; 404 for an unknown record |
| `test_validation.py` | a 422 with a field message for: no name, a name over 200 characters, a bad email, a value or probability out of range, a deal without an organization or a close date, a main contact from another organization (R11), "done" on an activity with no follow-up date, an activity on both or neither of a contact and a deal, an unknown stage, status or kind, and a `before_id` from another column; a website gets `https://` |
| `test_stages.py` | R1 to R4: only the six stages are accepted, and the first four count as open; a new deal gets its stage's probability unless one is given; a stage change resets the probability; a stage change with a probability keeps that probability; editing other fields keeps a probability set by hand; `furthest_stage` only moves forward; a deal created at Lost has New as its furthest stage |
| `test_moves.py` | R5, R9, R10: a move to another column adds "Moved from Proposal to Negotiation" and sets the probability; a move within a column adds nothing and only changes the place; the card lands above `before_id`, or at the bottom when it's null, below hidden old Won cards; a stage change through the edit route adds the same entry; a new deal, and a stage change through the edit route, go to the top; the order survives a restart |
| `test_customers.py` | R6: a move to Won, an edit that sets the stage to Won, and a deal created at Won all make the main contact a customer and add "Became a customer when … was won."; nothing happens if they're already a customer or there's no main contact; moving out of Won doesn't change them back |
| `test_main_contact.py` | R11: changing a deal's organization clears its main contact unless a new one from that organization is given. R12: a contact who moves organization is removed as main contact from their old organization's deals, and the contact's details list those deals for the warning |
| `test_activities.py` | R17, R22, R23: a note, call or email can be logged, edited and deleted; automatic entries get a 409 when edited or deleted, and can't be created through the API; a follow-up can be marked done and not done; clearing the follow-up date clears "done" |
| `test_timelines.py` | R18 to R21: a deal's timeline; a contact's timeline includes their main-contact deals, and the activity moves when the main contact changes; an organization's timeline includes its contacts' and deals' activity; newest first, with the later entry first when times match; each entry names its contact or deal |
| `test_deletes.py` | R13 to R16: each delete impact count matches what the delete then does; deleting an organization deletes its deals and their activities and keeps its contacts, with no organization and with their own activities; deleting a contact deletes their activities, including automatic ones, and keeps their deals with no main contact; deleting a deal deletes its activities |
| `test_dashboard.py` | 3.7 with a small hand-made data set: open pipeline, expected revenue rounded once, won this month and last month, win rate (and the no-closed-deals case), 12 months of revenue and deal counts with empty months as 0 and a 13th month left out, the funnel by furthest stage including lost deals, follow-ups in order with the 7-day edge, and the 10 latest entries including automatic ones |
| `test_seed.py` | the counts in 3.8, exactly where the spec gives a number; about 10 industries; revenue won rises over the year, with the last six months totalling more than the first six; every status is present; three contacts have no organization; values are in range and in steps of $500; main contacts work at their deal's organization; every won deal's main contact is a customer; furthest stages match the stage entries; each column starts in close date order; two runs on the same day give the same data; the exact counts hold on 2026-12-03, 2027-01-01, 2026-07-31 and 2028-02-29; `reset` replaces existing data, and succeeds when the app saves at the moment it starts dropping the tables, with the save succeeding too; every website uses `.example` |
| `test_speed.py` | Q3: at 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities, every list, a timeline of each kind, the dashboard and a move each answer in under 300 ms, leaving the rest of the second for the browser |
| `test_commands.py` | Q5 and Q7 from the root `package.json`: `dev:api` binds to `127.0.0.1`, no script sets an environment variable inline, and `test` runs Vitest, pytest and Playwright in that order |

### End-to-end tests (Playwright Test, `e2e/`)

Every test uses the fixture, so each one starts from fresh sample data. Any console error or warning fails it, and so does any request that leaves the computer.

| Test file | Proves |
|---|---|
| `start.spec.ts` | criterion 1: `/` is the dashboard, with today's date and figures; each of the five sections, opened from the sidebar, shows sample data; an unknown address shows "Page not found" with a link to the dashboard |
| `organizations.spec.ts` | criteria 2 and 3: add an organization, then find it by searching; sort by name both ways; edit it; refresh and it's still there; clicking its row opens its page, where the website is a link; the page shows its contacts, deals and timeline; "Add contact" there is set to it; deleting shows the exact sentence with counts, then its deals are gone from the Deals table and its contacts remain with no organization |
| `contacts.spec.ts` | criteria 2 and 3: the status filter and its counts, kept in the address after a refresh; add a lead, a qualified contact and a customer, one of them with no organization; Add contact straight after a filter click starts at that filter's status, with the CPU slowed; changing a main contact's organization shows the R12 warning and then removes them from those deals; the delete sentence; the contact page shows their organization and deals |
| `deals.spec.ts` | criteria 2 and 4: a deal can't be saved without an organization, and the form says why; the contact picker lists only people at the chosen organization; late deals have "Late" in the table and on their page; the table starts sorted by close date; 50 rows a page, with page controls; changing the stage in the form fills in the probability; setting the stage to Won in the form doesn't ask about the close date; deleting a deal says how many activities go with it, then removes it |
| `pipeline.spec.ts` | criterion 4: a mouse drag from Proposal to Negotiation changes the stage and probability, as the Deals table then shows; while the save request is held back, the header and column figures have already changed; a card dropped between two cards in another column, and one moved up within its own column, stay put after a refresh; a keyboard move (Space, arrow keys, Space) works; "Add deal" in Qualified starts the deal at Qualified, at the top; late cards show "Late"; clicking a card opens the deal's page; Won and Lost show only the last 30 days, with "Last 30 days" figures for those cards; "Add deal" in the header starts the deal at New; a drop in Won asks about the close date, and both answers do what they say; a failed save puts the card back and shows a message |
| `activities.spec.ts` | criterion 5: a note with a follow-up logged on a contact shows first in their timeline; an activity logged on a deal shows on the deal, its main contact and its organization; notes can be edited, and deleting one asks first; automatic entries have no Edit or Delete; a follow-up marked done on the timeline can be marked not done again; the contact and deal names in timeline entries link to their pages; a stage change adds its entry to the deal's timeline and to the dashboard's recent activity; moving a deal to Won makes its main contact a customer, with the entry on their timeline |
| `dashboard.spec.ts` | criteria 5 and 6: the four figures equal values the test works out from `GET /api/deals`; the line chart, bar chart and funnel are drawn with their labels; the overdue and coming-up lists match the data; marking a follow-up done removes it; the names in the follow-ups and recent activity link to their pages; a new follow-up due tomorrow appears under Coming up; marking a deal won updates "Won this month" and this month's point and bar |
| `reset.spec.ts` | criterion 2: after adding and deleting records, `npm run seed`, run while the app is still running, brings back the sample data, as a refresh shows |
| `speed.spec.ts` | Q3: after loading the full-size data set with `backend.tests.fullsize`, each of the five sections, a record page of each kind and the board are ready within a second of being opened |
| `screens.spec.ts` | Q4: at 1280 × 720 no screen scrolls sideways, and the board scrolls inside its own area |
| `accessibility.spec.ts` | Q8: axe finds no serious or critical problems on each screen and in each dialog; Tab reaches the sidebar, table actions and dialog fields with a visible focus ring; every form field has a label |

### Checks beyond the tests

- **Walk-through.** In phase 7, Claude uses the running app end to end through the Playwright MCP, the way a salesperson would. It checks each screen by eye against `docs/mockups/d-chosen.png`, checks the console, and fixes what it finds (criteria 7 and 8).
- **Fresh copy.** Phase 7 also proves the install and run steps on a fresh clone (criterion 1).
- **Edge.** Edge is checked by hand once, because it isn't installed on every computer that runs the tests.
- **Owner sign-off.** The owner then uses the app the same way in the Test stage and signs it off (criterion 8).

### Where each success criterion is proved

| Criterion | Tests |
|---|---|
| 1. One command, lands on the dashboard with sample data | `start.spec.ts`, `test_startup.py`, fresh-copy check |
| 2. Add, search, sort, edit, delete; kept; reset | `organizations`, `contacts`, `deals` and `reset` specs; `test_records.py`, `test_validation.py`, `test_deletes.py`, `test_startup.py` |
| 3. Status filter; linked records on each page | `contacts.spec.ts`, `organizations.spec.ts`, `StatusFilter.test.tsx` |
| 4. Pipeline drag, probability, order, figures, late, 30 days | `pipeline.spec.ts`, `deals.spec.ts`, `test_moves.py`, `test_stages.py`, `board.test.ts`, `closeDate.test.ts`, `dates.test.ts` |
| 5. Timelines, stage entries, won makes a customer, follow-ups | `activities.spec.ts`, `dashboard.spec.ts`, `test_activities.py`, `test_timelines.py`, `test_customers.py` |
| 6. Dashboard figures match the data | `dashboard.spec.ts`, `test_dashboard.py` |
| 7. Sharp, on brand, with the three charts | `accessibility.spec.ts`, `screens.spec.ts`, the walk-through |
| 8. Used end to end in a browser, then signed off | the walk-through in phase 7, then the owner in the Test stage |

### Traceability matrix

This matrix lists every requirement in `docs/spec.md`, how this plan builds it, and what proves it.

How to read the IDs:
- The rules (R) and quality goals (Q) keep the spec's own numbers.
- The concerns at the top of the spec are C1 to C5 (answered) and D1 to D7 (decided).
- Everything else is numbered by spec section, so 2.3.4 is the fourth requirement in section 2.3.

How to read the other columns:
- "P4.2" means phase 4, step 2 of the Order of work.
- Test names drop their folders and extensions: `board.test` is `frontend/src/lib/board.test.ts`, and `pipeline.spec` is `e2e/pipeline.spec.ts`.
- "Walk" is the phase 7 walk-through (P7.5), checked by eye against `docs/mockups/d-chosen.png`. Some look-and-feel rows have no automated test, so the walk-through is their only proof until the owner checks them in the Test stage.

#### Concerns

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| C1 | A card dropped in Won or Lost from another column asks "Set the close date to today?" | `lib/closeDate.ts` decides when to ask and words it (P3.2); `CloseDateDialog` (P3.5) opens after the drop (P5.3) | `closeDate.test`, `CloseDateDialog.test`, `pipeline.spec` |
| C2 | `npm install` once, which also installs the Python packages, then `npm run dev` | the root `postinstall` runs `uv sync` (P0.2); the steps go in `docs/STATUS.md` (P7.2) | fresh-copy check (P7.4) |
| C3 | A contact who changes organization stops being main contact there, after a warning | as R12 | as R12 |
| C4 | A deal's activity follows its current main contact | as R19 | as R19 |
| C5 | Automatic entries are read-only | as R17 | as R17 |
| D1 | The fonts are bundled with the app, not loaded from Google | Fontsource packages imported in `main.tsx` (P0.3) | the off-machine request check in `fixtures.ts`, on every spec |
| D2 | Darker text shades for small text; delete buttons in the darker Raspberry with white text | `@theme` tokens (P0.5); restyled button (P3.3) | `accessibility.spec` (contrast); Walk |
| D3 | Six stages on five brand colors, with Raspberry kept for late, overdue and delete | `lib/stages.ts` (P3.2) and the tokens (P0.5) | `stages.test`; Walk |
| D4 | The funnel counts each deal at every stage up to the furthest it reached | `furthest_stage`, kept by `change_stage` (P1.3); the funnel query (P1.6) | `test_stages.py`, `test_dashboard.py` |
| D5 | Sample data is dated from today, and `npm run seed` brings it up to date | `build(conn, today)` (P2.1) | `test_seed.py`, run on four different days |
| D6 | No logo; the name "Accountable" as a wordmark | `Sidebar` (P0.5) | `start.spec`; Walk |
| D7 | Tables show 50 rows a page | `DataTable` paging (P3.4) | `DataTable.test`, `deals.spec` |

#### 1. Scope

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 1.1 | Everything under "Proposed outcome" in the intent, and nothing on its "Not in the MVP" list | phases 0 to 7; Risk 15 | the success criteria tests above; P7.6 matrix check |

#### 2.1 Records

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 2.1.1 | Organization name is required, up to 200 characters | Pydantic and Zod schemas (P1.2, P3.2); `OrganizationDialog` (P3.5) | `test_validation.py`, `schemas.test` |
| 2.1.2 | Website is optional, shown as a link, with `https://` added when it's left off | `schemas.py` (P1.2); `lib/website.ts` (P3.2); the link in the table and on the page (P4.1) | `test_validation.py`, `website.test`, `organizations.spec` |
| 2.1.3 | Industry is free text, and the form suggests industries already in use | a `datalist` in `OrganizationDialog` (P4.1) | `organizations.spec` |
| 2.1.4 | Notes, as long text | a textarea in `OrganizationDialog`, shown on the page (P4.1) | `organizations.spec` |
| 2.1.5 | Contact name is required; email must look like an email; phone and job title are optional | schemas (P1.2, P3.2); `ContactDialog` (P3.5) | `test_validation.py`, `schemas.test` |
| 2.1.6 | A contact's organization is optional | nullable `organization_id` (P1.1); the picker can be left empty (P4.2) | `test_records.py`, `contacts.spec` |
| 2.1.7 | Status is lead, qualified or customer, and starts as lead | a check on `status` (P1.1); the default in `schemas.py` (P1.2) | `test_records.py`, `test_validation.py` |
| 2.1.8 | A deal's name, organization, stage, value, probability and close date are required | schemas (P1.2, P3.2); `DealDialog` (P3.5) | `test_validation.py`, `schemas.test`, `deals.spec` |
| 2.1.9 | Value in whole dollars from 0 to 100,000,000; probability a whole percent from 0 to 100 | integer columns with checks (P1.1); schemas (P1.2, P3.2) | `test_validation.py`, `schemas.test` |
| 2.1.10 | A deal's main contact is optional, and must work at the deal's organization | as R11 | as R11 |
| 2.1.11 | An activity is a note, call or email, needs a description, and relates to exactly one contact or deal | the `kind` check and the exactly-one check (P1.1); schemas (P1.2) | `test_validation.py`, `test_activities.py` |
| 2.1.12 | "When" is a date and time, and defaults to now | the default in `schemas.py` (P1.2); `ActivityForm` fills it in (P4.4) | `ActivityForm.test`, `test_activities.py` |
| 2.1.13 | The follow-up date is optional, and "done" applies only when there is one | schemas and the activity routes (P1.2, P1.4) | `test_validation.py`, `test_activities.py` |
| 2.1.14 | The app adds two automatic kinds: stage move and became a customer | `change_stage` (P1.3) | `test_moves.py`, `test_customers.py` |

#### 2.2 Rules

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| R1 | The stages in order, with the first four open | `rules.py` (P1.2) and `lib/stages.ts` (P3.2) | `test_stages.py`, `stages.test` |
| R2 | Usual probabilities: 10, 25, 50, 75, 100 and 0% | the same two files | `test_stages.py`, `stages.test` |
| R3 | A stage change sets the new stage's probability, unless the same change sets one by hand; the form fills it in | `change_stage` (P1.3); `DealDialog` (P4.3) | `test_stages.py`, `deals.spec`, `pipeline.spec` |
| R4 | A new deal gets its stage's probability unless one is given | the create route calls `change_stage`'s probability logic (P1.3) | `test_stages.py` |
| R5 | Every stage change adds "Moved from … to …"; a move within a column only changes the place | `change_stage` (P1.3) | `test_moves.py`, `activities.spec` |
| R6 | Won makes the main contact a customer, with an entry, and leaving Won doesn't undo it | `change_stage`, inside the request's transaction (P1.3) | `test_customers.py`, `activities.spec` |
| R7 | A deal is late when it's open and its close date is before today | `isLate` (P3.2); `LateLabel` on the table, page and card (P4.3, P5.1) | `dates.test`, `deals.spec`, `pipeline.spec` |
| R8 | Won and Lost show close dates no more than 30 days ago, future ones included; the Deals table shows every deal | `inBoardWindow` (P3.2); `columnDeals` (P5.1) | `dates.test`, `board.test`, `pipeline.spec` |
| R9 | A dropped card stays where it was dropped, after a refresh and a restart | `place` and the move route (P1.3); `beforeIdAfterDrop` (P5.2) | `test_moves.py`, `board.test`, `pipeline.spec` |
| R10 | A new deal, and a stage change made in the form, go to the top of the column | `place(…, "top")` (P1.3) | `test_moves.py`, `pipeline.spec` |
| R11 | The main contact must work at the deal's organization, and changing the organization clears it | checks in the deal routes (P1.2, P1.3); `DealDialog` (P4.3) | `test_validation.py`, `test_main_contact.py`, `deals.spec` |
| R12 | A contact who changes organization is removed as main contact there, after a warning | `drop_main_contact_elsewhere` (P1.3); `lib/mainContact.ts` (P3.2); `ContactDialog` (P4.2) | `test_main_contact.py`, `mainContact.test`, `contacts.spec` |
| R13 | Deleting asks first, names the record and gives the counts | the `/delete-impact` routes (P1.5); `lib/deleteImpact.ts` (P3.2); `ConfirmDelete` (P3.5) | `test_deletes.py`, `deleteImpact.test`, `ConfirmDelete.test`, the three record specs |
| R14 | Deleting an organization deletes its deals and their activities, and keeps its contacts | foreign key cascades (P1.1, P1.5) | `test_deletes.py`, `organizations.spec` |
| R15 | Deleting a contact deletes their activities and keeps their deals, with no main contact | the same | `test_deletes.py`, `contacts.spec` |
| R16 | Deleting a deal deletes its activities | the same | `test_deletes.py`, `deals.spec` |
| R17 | Notes, calls and emails can be edited, and deleted after confirming; automatic entries can't | 409 from the activity routes (P1.4); `Timeline` (P4.4) | `test_activities.py`, `activities.spec` |
| R18 | A deal's timeline | `timeline.py` (P1.4) | `test_timelines.py`, `activities.spec` |
| R19 | A contact's timeline includes the deals where they're main contact, following the current main contact | `timeline.py` (P1.4) | `test_timelines.py`, `activities.spec` |
| R20 | An organization's timeline includes its contacts' and deals' activity | `timeline.py` (P1.4) | `test_timelines.py`, `activities.spec` |
| R21 | Newest first, with the later entry first on a tie; each entry names its contact or deal | ordered by `occurred_at`, then `id`, newest first (P1.4); `Timeline` (P4.4) | `test_timelines.py`, `activities.spec` |
| R22 | Overdue means before today; coming up means today to 7 days after | the dashboard query (P1.6); `followUpState` (P3.2) | `test_dashboard.py`, `dates.test`, `dashboard.spec` |
| R23 | A follow-up shows until done, can be marked done on the dashboard or timeline, and not done again on the timeline | the activity `PATCH` (P1.4); `Timeline` (P4.4); `FollowUps` (P6.5) | `test_activities.py`, `activities.spec`, `dashboard.spec` |
| R24 | "Today" is the date on the computer | `settings.today()` (P0.4); `todayISO()` (P3.2) | `test_dashboard.py` and `test_seed.py` with set days; `dates.test` |

#### 2.3 Screens

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 2.3.1 | A sidebar links to the five sections | `Sidebar` (P0.5) | `start.spec` |
| 2.3.2 | Every record name on every screen links to its page, except the organization on a pipeline card | `RecordLink` (P3.3), used in tables, pages, timelines and dashboard lists; each pipeline card is itself a link to its deal (P5.1) | `organizations.spec`, `activities.spec`, `dashboard.spec`, `pipeline.spec` |
| 2.3.3 | The dashboard is the landing page, at `/` | `router.tsx` (P0.5) | `start.spec` |
| 2.3.4 | Four figures: open pipeline, expected revenue, won this month with last month beside it, and win rate | `GET /dashboard` (P1.6); `Figures` (P6.1) | `test_dashboard.py`, `dashboard.spec` |
| 2.3.5 | A line chart of revenue won per month over 12 months | `months` (P1.6); `RevenueChart` (P6.2) | `test_dashboard.py`, `dashboard.spec` |
| 2.3.6 | A bar chart of deals won per month | `months` (P1.6); `WonChart` (P6.3) | `test_dashboard.py`, `dashboard.spec` |
| 2.3.7 | A funnel of the value reaching each stage | `funnel` (P1.6); `Funnel` (P6.4) | `test_dashboard.py`, `dashboard.spec` |
| 2.3.8 | Follow-ups as Overdue and Coming up, each with its description, record, date and a box | `follow_ups` (P1.6); `FollowUps` (P6.5) | `test_dashboard.py`, `dashboard.spec` |
| 2.3.9 | Recent activity: the latest 10 entries, automatic ones included | `recent` (P1.6); `RecentActivity` (P6.5) | `test_dashboard.py`, `activities.spec` |
| 2.3.10 | Organizations table with name, industry, website, contacts and open deals, and "Add organization" | `contact_count` and `open_deal_count` (P1.2); `OrganizationsPage` (P4.1) | `test_records.py`, `organizations.spec` |
| 2.3.11 | Organization page: details, notes, contacts with "Add contact", deals with "Add deal", timeline, Edit and Delete | `OrganizationPage` (P4.1, P4 intro) | `organizations.spec` |
| 2.3.12 | A status filter on contacts, with counts, kept in the address | `StatusFilter` (P4.2) | `StatusFilter.test`, `contacts.spec` |
| 2.3.13 | Contacts table with name, organization, job title, email, phone and status | `ContactsPage` (P4.2) | `contacts.spec` |
| 2.3.14 | "Add contact" starts with the status the filter shows | `ContactsPage` (P4.2) | `StatusFilter.test`, `contacts.spec` |
| 2.3.15 | Contact page: details, organization, deals where they're main contact, timeline with "Log activity", Edit and Delete | `ContactPage` (P4.2, P4.4) | `contacts.spec`, `activities.spec` |
| 2.3.16 | Deals table with name, organization, main contact, stage, value, probability and close date; late ones in the alert color with "Late"; "Add deal" | `DealsPage` (P4.3) | `deals.spec` |
| 2.3.17 | Deal page: details, expected revenue, "Late", timeline with "Log activity", Edit and Delete | `DealPage` (P4.3, P4.4) | `deals.spec`, `activities.spec` |
| 2.3.18 | Above the board: the total value and expected revenue of open deals | `boardTotals` (P3.2); the board header (P5.1) | `board.test`, `pipeline.spec` |
| 2.3.19 | Six columns, each heading with the stage, count and total; expected revenue on open columns; Won and Lost figures for the cards they show | `columnTotals` (P3.2); `Column` (P5.1) | `board.test`, `pipeline.spec` |
| 2.3.20 | Cards show name, organization, value, close date and "Late", and clicking one opens the deal | `DealCard` (P5.1) | `pipeline.spec` |
| 2.3.21 | Drag to any place in any column, by mouse or keyboard; figures change on the drop; a failed save puts the card back with a message | dnd-kit sensors, `applyMove` and the rollback (P5.2) | `board.test`, `pipeline.spec` |
| 2.3.22 | The close date question: the move saves at once; two buttons with the dates; the 30-day note; closing keeps the date; the deal form doesn't ask | `lib/closeDate.ts` (P3.2); `CloseDateDialog` (P3.5, P5.3) | `closeDate.test`, `CloseDateDialog.test`, `pipeline.spec`, `deals.spec` |
| 2.3.23 | Each column's "Add deal" starts the deal at that stage | `DealDialog` with the stage set (P5.4) | `pipeline.spec` |

#### 2.4 Every table

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 2.4.1 | Search as you type, in any shown column, ignoring case | `lib/search.ts` (P3.2) in `DataTable` (P3.4) | `search.test`, `DataTable.test`, `organizations.spec` |
| 2.4.2 | A click on a heading sorts and a second click reverses; tables start by name, and Deals by the soonest close date | TanStack Table sorting (P3.4) | `DataTable.test`, `organizations.spec`, `deals.spec` |
| 2.4.3 | "Add" opens a dialog for the new record | the record dialogs (P3.5) | `organizations.spec`, `contacts.spec`, `deals.spec` |
| 2.4.4 | Edit opens the same dialog, Delete opens the confirm, and the rest of the row opens the page | `DataTable` row actions (P3.4) | `DataTable.test`, `organizations.spec` |
| 2.4.5 | 50 rows a page, with page controls | TanStack Table paging (P3.4) | `DataTable.test`, `deals.spec` |
| 2.4.6 | A short line when nothing matches | `DataTable` (P3.4) | `DataTable.test` |

#### 2.5 Logging activity

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 2.5.1 | "Log activity" on contact and deal pages: type, description, when (now by default) and an optional follow-up | `ActivityForm` (P4.4) | `ActivityForm.test`, `activities.spec` |
| 2.5.2 | Notes, calls and emails have Edit and Delete; a follow-up shows its date, in the alert color when overdue, with a box to mark it done | `Timeline` (P4.4) | `activities.spec` |

#### 2.6 Quality

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| Q1 | No requests beyond the computer | Fontsource fonts and no CDNs (P0.3) | the off-machine request check in `fixtures.ts`, on every spec |
| Q2 | Every change is saved, and is still there after a refresh and a restart | one transaction per request (P0.4, P1.1) | `test_startup.py`, `test_moves.py`; the refresh checks in `organizations.spec` and `pipeline.spec` |
| Q3 | Every screen is ready within a second at full size, and a card moves the moment it's dropped | indexes (P1.1); paging (P3.4); the move shown before it's saved (P5.2); `tests/fullsize.py` | `test_speed.py`, `speed.spec`; the held-save check in `pipeline.spec` |
| Q4 | Chrome and Edge, on screens from 1280 × 720 | the board scrolls inside its own area (P5.1) | `screens.spec`; Edge by hand (P7.5) |
| Q5 | The commands work the same on Mac, Linux and Windows | npm scripts with no inline variables, and paths through `pathlib` and `path.resolve` (P0.2) | `test_commands.py`, fresh-copy check. Only Windows is available here, so nothing is run on Mac or Linux |
| Q6 | No errors or warnings in the console | each one fixed where it comes from, from P0.6 on | the console check in `fixtures.ts`, on every spec |
| Q7 | The backend listens only on 127.0.0.1, and answers only requests addressed to 127.0.0.1 or localhost | `--host 127.0.0.1` in `dev:api` and in the e2e config (P0.2); `TrustedHostMiddleware` in `create_app` | `test_commands.py`, `test_startup.py` |
| Q8 | Keyboard access, visible focus, labelled fields and 4.5:1 text contrast | the focus ring and labels (P3.3, P3.5); the keyboard sensor (P5.2); the text shades (P0.5) | `accessibility.spec`; the keyboard move in `pipeline.spec` |

#### 3.1 Architecture

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.1.1 | Vite on 5173 proxies `/api` to FastAPI on 127.0.0.1:8000 | `vite.config.ts` (P0.3); `dev:api` (P0.2) | phase 0 check; every spec, through the e2e ports |
| 3.1.2 | The backend owns every rule; the frontend repeats only the figures, late, the 30-day window and the stage probability | rules in `rules.py` (P1); the repeats in `lib/` (P3.2) | pytest for the rules; Vitest for the repeats |
| 3.1.3 | Startup creates missing tables and fills a new database | `create_app` (P1.1, P2.2) | `test_startup.py` |
| 3.1.4 | Foreign keys on for every connection; R6 and R12 run in the same transaction as the change | `make_engine` and the request dependency (P0.4, P1.1) | `test_deletes.py`, `test_customers.py`, `test_main_contact.py` |
| 3.1.5 | `ACCOUNTABLE_DB`, defaulting to `data/accountable.db`, with `data/` git-ignored | `settings.py` (P0.4); `.gitignore` (P0.2) | `test_startup.py` |

#### 3.2 Repository layout

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.2.1 | The layout in 3.2 | Files that change, which adds `backend/timeline.py`, `backend/tests/fullsize.py` and `frontend/public/favicon.svg` | P7.6 matrix check |

#### 3.3 Database

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.3.1 | `id`, `created_at` and `updated_at` in UTC on every table; dates as `YYYY-MM-DD` | `db.py` (P1.1) | `test_records.py` |
| 3.3.2 | The columns and checks of the four tables | `db.py` (P1.1) | `test_validation.py`, `test_startup.py` |
| 3.3.3 | Cascades and set-null on delete | foreign keys in `db.py` (P1.1) | `test_deletes.py` |
| 3.3.4 | The listed indexes | `db.py` (P1.1) | `test_startup.py` |
| 3.3.5 | `position` within each column; `furthest_stage` only moves forward, and is New for a deal created at Lost | `place` and `advance_furthest` (P1.3) | `test_moves.py`, `test_stages.py` |

#### 3.4 API

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.4.1 | JSON under `/api`; 404 for unknown records, 422 with a message per field, 409 for a refused change | the routers and `field_error` (P1.2) | `test_records.py`, `test_validation.py`, `test_activities.py` |
| 3.4.2 | Organization routes, including delete impact and timeline | `api/organizations.py` (P1.2, P1.4, P1.5) | `test_records.py`, `test_deletes.py`, `test_timelines.py` |
| 3.4.3 | Contact routes, with `?status=` and the deals where they're main contact | `api/contacts.py` (P1.2 to P1.5) | `test_records.py`, `test_main_contact.py` |
| 3.4.4 | Deal routes, where `PATCH` applies R3, R5, R6, R10 and R11 | `api/deals.py` (P1.2, P1.3) | `test_stages.py`, `test_moves.py`, `test_customers.py`, `test_main_contact.py` |
| 3.4.5 | `POST /deals/{id}/move` with `stage` and `before_id` | `api/deals.py` and `place` (P1.3) | `test_moves.py` |
| 3.4.6 | Activity routes, with 409 for automatic entries | `api/activities.py` (P1.4) | `test_activities.py` |
| 3.4.7 | `GET /dashboard` | `api/dashboard.py` (P1.6) | `test_dashboard.py` |

#### 3.5 Frontend

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.5.1 | The libraries in the table | `frontend/package.json` (P0.3) | P7.6 matrix check |
| 3.5.2 | The routes in 2.3, and "Page not found" for any other address | `router.tsx` and `NotFoundPage` (P0.5) | `start.spec` |
| 3.5.3 | Data through query hooks, reloaded after any change | every change reloads every query (P3.1) | `dashboard.spec` (a won deal updates the figures), `activities.spec` |
| 3.5.4 | Board moves show first, then save, and go back if saving fails | `applyMove` and the rollback (P5.2) | `board.test`, `pipeline.spec` |
| 3.5.5 | The shared pieces: `DataTable`, the record dialogs, `ConfirmDelete`, `Timeline`, `ActivityForm`, the pills, `LateLabel`, `Money` and `DateText` | P3.3 to P3.5, P4.4 | their component tests and the specs |

#### 3.6 Visual design

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.6.1 | The color tokens | `@theme` in `styles/index.css` (P0.5) | Walk |
| 3.6.2 | Text shades with at least 4.5:1 contrast; links in the darker Cerulean; tinted pills | tokens (P0.5); pills and `RecordLink` (P3.3) | `accessibility.spec` |
| 3.6.3 | The same stage and status colors everywhere | `lib/stages.ts` (P3.2) | `stages.test`; Walk |
| 3.6.4 | Board headings: New on the darker Cerulean with white text, Negotiation white on Midnight, the rest with Midnight text | `Column` (P5.1) | `accessibility.spec` (contrast); Walk |
| 3.6.5 | Instrument Sans at 28, 18, 14 and 12px | tokens (P0.5) | Walk |
| 3.6.6 | JetBrains Mono for money, percentages, counts and figures; money and percentages right-aligned in tables | `Money` (P3.3); `DataTable` (P3.4) | Walk |
| 3.6.7 | Instrument Serif only for the dashboard's date and empty-state lines | `EmptyState` (P3.3); the dashboard header (P6.1) | Walk |
| 3.6.8 | Panels: white, with 16px corners and no outline or shadow | `Panel` (P3.3) | Walk |
| 3.6.9 | Cards: 10px corners, a small shadow, 6px apart; a late card with "Late" in the top right and its date in the darker Raspberry | `DealCard` (P5.1) | `pipeline.spec` ("Late"); Walk |
| 3.6.10 | A dragged card lifts and tilts, its old place fades, and a grey slot shows where it lands | `DragOverlay` (P5.2) | Walk |
| 3.6.11 | 42px headings with 12px corners; 10px buttons and inputs; filled inputs with no border; a 2px Cerulean focus ring, Sea Green in the sidebar; round pills | `Column` (P5.1); restyled components (P3.3) | `accessibility.spec` (focus); Walk |
| 3.6.12 | No borders on one edge, no lines between table rows, no gradients | `DataTable` (P3.4); the flat chart fill (P6.2) | Walk |
| 3.6.13 | Sidebar: 224px of Midnight, the wordmark, five sections with icons, the active one on a Sea Green pill | `Sidebar` (P0.5) | `start.spec`; Walk |
| 3.6.14 | Main area with 32px padding; a header row with the title and main button; panels 20px apart | `Layout` and `PageHeader` (P0.5, P3.3) | Walk |
| 3.6.15 | Designed for 1280 to 1920px; the board scrolls inside its area, and the page never scrolls sideways | `Board` (P5.1) | `screens.spec` |
| 3.6.16 | Dashboard layout: title and date, four figures, the full-width line chart, then funnel over bars, follow-ups and recent activity | `DashboardPage` (P6 intro) | Walk |
| 3.6.17 | Pipeline layout: a header with the title, three figures and "Add deal"; six equal columns, each with heading, figures, "Add deal" and cards | `PipelinePage` and `Column` (P5.1) | `pipeline.spec`; Walk |
| 3.6.18 | Charts: brand fonts, horizontal grid lines only, no frame, 12px muted axis labels, short money on axes, white tooltips with full amounts | `RevenueChart` and `WonChart` (P6 intro, P6.2, P6.3) | Walk |
| 3.6.19 | Line chart: a 2px Sea Green line, a flat wash, points on hover, and labels on the best month and "So far" | `RevenueChart` (P6.2) | `dashboard.spec`; Walk |
| 3.6.20 | Bar chart: bars at most 24px wide with 4px rounded tops, the current month lighter, numbers on the best and current months | `WonChart` (P6.3) | `dashboard.spec`; Walk |
| 3.6.21 | Funnel: tapering bands in stage colors with 3px gaps; name, value, count and share beside each; a note under it | `Funnel` (P6.4) | `dashboard.spec`; Walk |
| 3.6.22 | Every band and highlighted point has a text label | P6.2 to P6.4 | `dashboard.spec` |
| 3.6.23 | Short, plain, sentence-case labels with no exclamation marks | all screen text | Walk |
| 3.6.24 | Money always with its currency; short forms only on axes and figures, with the full amount on hover | `lib/money.ts` (P3.2); `Figures` (P6.1) | `money.test`; Walk |
| 3.6.25 | Dates as `Dec 3, 2026` and times as `2:15 PM` | `lib/dates.ts` (P3.2) | `dates.test` |
| 3.6.26 | Delete dialogs spell out what will happen | `lib/deleteImpact.ts` (P3.2) | `deleteImpact.test`, the record specs |
| 3.6.27 | Errors say what failed and what to do | messages in `api/client.ts` and the query error state (P3.1); the failed move (P5.2) | `pipeline.spec` |

#### 3.7 Dashboard figures

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.7.1 | "The last 12 months" is this month and the 11 before it | `api/dashboard.py` (P1.6) | `test_dashboard.py` |
| 3.7.2 | Open pipeline, and expected revenue rounded once | P1.6; `boardTotals` (P3.2) | `test_dashboard.py`, `board.test`, `dashboard.spec` |
| 3.7.3 | Won this month, with last month beside it | P1.6 | `test_dashboard.py`, `dashboard.spec` |
| 3.7.4 | Win rate over 12 months | P1.6, P6.1 | `test_dashboard.py`, `dashboard.spec` |
| 3.7.5 | Revenue and deals won per month | P1.6 | `test_dashboard.py` |
| 3.7.6 | The funnel, by furthest stage, over open deals and deals closed in the 12 months | P1.6 | `test_dashboard.py` |
| 3.7.7 | Follow-ups: overdue oldest first, coming up soonest first | P1.6 | `test_dashboard.py` |
| 3.7.8 | Recent activity: the latest 10 by "when" | P1.6 | `test_dashboard.py` |

#### 3.8 Sample data

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.8.1 | Built from a fixed random seed, dated from today, the same each time | `build` (P2.1) | `test_seed.py` |
| 3.8.2 | About 30 fictional organizations in about 10 industries, with `.example` websites | P2.1 | `test_seed.py` |
| 3.8.3 | About 90 contacts at every status, three with no organization; won deals' main contacts are customers | P2.1 | `test_seed.py` |
| 3.8.4 | About 70 deals from $10,000 to $250,000 in steps of $500: about 25 open with 4 late, about 30 won and rising with 4 in the last 30 days, about 15 lost with 3 in the last 30 days | P2.1 | `test_seed.py` |
| 3.8.5 | Stage entries and furthest stages that match how each deal got to its stage | P2.1 | `test_seed.py` |
| 3.8.6 | About 300 activities, with 5 follow-ups overdue, 6 coming up and the rest done | P2.1 | `test_seed.py` |
| 3.8.7 | Each column starts in close date order | P2.1 | `test_seed.py` |
| 3.8.8 | `npm run seed` replaces everything, with or without the app running | `reset` (P2.2) | `test_seed.py`; `reset.spec`, with the servers running |

#### 3.9 Commands

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.9.1 | `npm install` once, which also runs `uv sync` | `postinstall` (P0.2) | fresh-copy check (P7.4) |
| 3.9.2 | `npm run dev` starts both servers, opens the dashboard, and stops both on Ctrl+C | the `dev` scripts (P0.2) | phase 0 check; fresh-copy check |
| 3.9.3 | `npm test` runs Vitest, then pytest, then Playwright, and fails if any test fails | the `test` script (P0.2) | `test_commands.py`; P7.3 |
| 3.9.4 | `npm run seed` resets the data to the sample data | the `seed` script (P0.2, P2.2) | `reset.spec` |
| 3.9.5 | The prerequisites, and "Install and run" in `docs/STATUS.md` for someone non-technical | P7.2 | the fresh-copy check follows it |

#### 3.10 Testing

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.10.1 | Vitest covers `lib/`, the delete wording, the status filter and the close date question | the Vitest tests (P3 to P5) | `npm test` |
| 3.10.2 | pytest on a temporary database with a fixed today: every rule, the dashboard, deletes, validation, card order and speed | `conftest.py` (P0.6, P1) | `npm test` |
| 3.10.3 | Playwright on the installed Chrome, with its own servers, ports and fresh data, covering every success criterion and failing on console errors | `playwright.config.ts` and `fixtures.ts` (P0.6) | `npm test` |
| 3.10.4 | No test touches `data/accountable.db` | temporary databases and `e2e/.tmp/`; guards in `conftest.py` and `fixtures.ts` | the guards stop the run |

#### 3.11 Chosen mockup

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 3.11.1 | The build follows `d-chosen.html` | screen checks in P4 to P6, and P7.5 | Walk; the Test stage's comparison |
| 3.11.2 | The app bundles its fonts, where the mockups load them from Google | as D1 | as D1 |

#### 4 and 5. Success criteria and later

| ID | Requirement | How the plan builds it | Proved by |
|---|---|---|---|
| 4.1 | Each success criterion in the intent is met | the phases, as mapped in "Where each success criterion is proved" above | the tests in that table |
| 5.1 | Nothing is built for users or permissions; all data goes through the API; SQLAlchemy Core is used throughout | Risk 15; P1 | P7.6 matrix check |
