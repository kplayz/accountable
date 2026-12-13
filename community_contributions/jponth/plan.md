# Plan: building the Accountable MVP

Built from `docs/intent.md`, `docs/spec.md` and `docs/TECH_STACK.md`. Those say what the app does and how it's built; this says which files to write, in what order, what could go wrong, and how we prove it works. Where this plan makes a choice the other docs leave open, it says so under "Decisions" in Order of work.

The repo has no code yet. Everything below is new except `.gitignore` and `docs/STATUS.md`.

## Files that change

### Root

| File | What it holds |
|---|---|
| `package.json` | npm workspaces (`frontend`), dev dependencies `concurrently`, `openapi-typescript`, `@playwright/test` and `@axe-core/playwright`, and the scripts `dev`, `seed`, `gen:types`, `test`, `test:backend`, `test:frontend`, `test:e2e` |
| `package-lock.json` | written by npm |
| `pyproject.toml`, `uv.lock` | written by `uv add`: `fastapi`, `uvicorn`, `sqlalchemy`, `pydantic`, `email-validator`; dev group `pytest`, `httpx`, `ruff`. Pytest config (`testpaths = ["backend/tests"]`) and ruff config live here |
| `playwright.config.ts` | Chrome channel, one worker, two `webServer` entries on ports 8001 and 5174 with their own database |
| `.gitignore` | add `data/` (the `*.db` rule already covers the file; this keeps the folder's journal files out too) and `frontend/openapi.json` (the intermediate schema file; the generated `schema.d.ts` is committed) |
| `docs/STATUS.md` | updated at the end of each phase |

### Backend (`backend/`)

| File | What it holds |
|---|---|
| `__init__.py`, `app/__init__.py`, `app/routers/__init__.py` | empty, so `backend.app` imports from the repo root |
| `app/main.py` | FastAPI app, lifespan hook that creates tables and seeds a new database, mounts routers under `/api`. Run as a module (`python -m backend.app.main`), it prints the OpenAPI schema as JSON for `gen:types` |
| `app/db.py` | engine (path from `ACCOUNTABLE_DB_PATH`, else `<repo>/data/accountable.db`, resolved from this file's location, not the working directory), `PRAGMA foreign_keys=ON` on every connection, the four tables with columns, CHECKs and indexes from TECH_STACK, `create_all`, `is_new_database()` |
| `app/clock.py` | `today()` and `now()`, the only place the app reads the clock, so tests can pin the date |
| `app/schemas.py` | Pydantic request and response models for every endpoint, including the activity "contact or deal" check and blank-string-to-`None` |
| `app/rules.py` | `STAGE_PROBABILITY`, `create_deal`, `update_deal`, `move_deal`, `apply_stage_change`, `position_between`, `renumber_column`, `deactivate_preview`, `deactivate_organization`, `reactivate_organization`, `deactivate`/`reactivate` for contacts, deals and activities, `log_activity`, `update_activity`. Every function takes a connection and runs inside the caller's `engine.begin()` transaction |
| `app/queries.py` | the read definitions several routers share, as SQLAlchemy expressions and small select builders: `is_open_deal`, `is_late_deal`, `expected_revenue`, `open_followups`, `visible_activities` (active, and every linked contact and deal active). No business logic that changes data; that stays in `rules.py` |
| `app/routers/organizations.py` | list (with contact count, open deal count, open pipeline value), get with contacts and deals, create, patch, deactivate-preview, deactivate, reactivate |
| `app/routers/contacts.py` | list with `status` filter, get with organization, deals and timeline, create, patch, deactivate, reactivate |
| `app/routers/deals.py` | list with expected revenue and late flag, get with links and timeline, create, patch, move, deactivate, reactivate |
| `app/routers/activities.py` | list (by contact or deal), create, patch, deactivate, reactivate |
| `app/routers/dashboard.py` | `GET /api/dashboard` and `GET /api/followups` |
| `app/routers/search.py` | `GET /api/search?q=` |
| `app/seed.py` | deterministic sample data relative to `today()`; `python -m backend.app.seed` wipes and reseeds |
| `tests/conftest.py` | temp-file database per test, `TestClient`, pinned `today()`, small factory helpers |
| `tests/test_*.py` | see Proof |

### Frontend (`frontend/`)

| File | What it holds |
|---|---|
| `package.json` | React, React DOM, React Router, TanStack Query, TanStack Table, Recharts, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, Radix primitives (dialog, dropdown-menu, switch, checkbox, tooltip, toggle-group), Sonner, lucide-react, `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono`. Dev: Vite, `@vitejs/plugin-react`, TypeScript, Vitest, jsdom, Testing Library (react, user-event, jest-dom) |
| `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json` | Vite setup. The proxy target is `http://127.0.0.1:${ACCOUNTABLE_API_PORT ?? 8000}`, and the dev port reads `ACCOUNTABLE_WEB_PORT ?? 5173`, so e2e can run beside `npm run dev`. Vitest config (jsdom, `src/test/setup.ts`) lives in `vite.config.ts` |
| `src/main.tsx`, `src/App.tsx` | font imports, QueryClient, router with the six routes plus three detail routes, page layout, Sonner toaster |
| `src/test/setup.ts` | jest-dom matchers |
| `src/api/client.ts` | the only `fetch`: JSON in and out, throws an `ApiError` carrying 422 field errors |
| `src/api/schema.d.ts` | generated by `npm run gen:types` from the backend's OpenAPI schema; committed, never edited by hand |
| `src/api/types.ts` | short names for the generated types (`export type Deal = components["schemas"]["DealOut"]` and so on); no hand-written fields |
| `src/api/keys.ts` | every query key, as functions (`keys.deals.list()`, `keys.deals.detail(id)`, `keys.dashboard()` and so on) |
| `src/api/organizations.ts`, `contacts.ts`, `deals.ts`, `activities.ts`, `dashboard.ts`, `search.ts` | query and mutation hooks, using keys from `keys.ts`; each mutation invalidates the keys it affects (a deal change invalidates deals, which the pipeline board also reads, the dashboard, and the deal's organization and contact) |
| `src/lib/format.ts` | `money` (`$12,500`), `moneyShort` (`$85K`, `$1.2M`), `percent`, `date`, `dateTime`, `relativeDue` ("5 days overdue", "in 2 days", "today") |
| `src/lib/stages.ts` | the six stages: key, label, color token, probability, `isOpen` |
| `src/lib/pipeline.ts` | pure functions: `columnTotals`, `boardTotals`, `neighborsAt(column, index)`, `applyMove(board, move)` for the optimistic update |
| `src/styles/tokens.css`, `src/styles/global.css` | every color, font, radius and shadow from the spec as CSS variables; resets, focus ring, `.num` tabular mono |
| `src/components/` (each with its `.module.css`) | `TopBar`, `GlobalSearch`, `DataTable` (TanStack Table: search box, sortable headings, Show inactive switch, row Edit/Deactivate/Reactivate, row click), `RecordDialog` and `fields/` (text, textarea, select, number, date, record picker), `ConfirmDialog`, `Timeline`, `ActivityDialog`, `StageBadge`, `StatusPill`, `InactivePill`, `LateBadge`, `Skeleton`, `EmptyState`, `ErrorPanel`, `PageHeader` |
| `src/pages/Dashboard/` | `DashboardPage`, `FigureStrip` (with `Sparkline` and the stage-split bar), `RevenueChart`, `DealsWonChart`, `Funnel`, `FollowUps`, `RecentActivity` |
| `src/pages/Organizations/` | `OrganizationsPage`, `OrganizationDetailPage`, `OrganizationForm` |
| `src/pages/Contacts/` | `ContactsPage` (with status filter), `ContactDetailPage`, `ContactForm` |
| `src/pages/Deals/` | `DealsPage`, `DealDetailPage`, `DealForm` (contact picker lists the chosen organization's contacts first; changing stage fills in that stage's probability) |
| `src/pages/Pipeline/` | `PipelinePage`, `PipelineColumn`, `DealCard` (with a menu holding "Move to stage") |
| `src/**/*.test.ts(x)` | see Proof |

### End-to-end (`e2e/`)

| File | What it holds |
|---|---|
| `fixtures.ts` | a `test` that fails on any console error or page error, and an `api` helper for reading `/api` directly to compare figures |
| `*.spec.ts` | see Proof |

## Order of work

Each phase ends with its tests passing and `docs/STATUS.md` updated. Don't start a phase until the one before it is green.

"Covers" lists the `docs/spec.md` requirements each phase builds.

### Phase 0: Scaffold

Covers: NFR-01, TYPE-01, TYPE-02, COL-01, SURF-01, SURF-05, LAY-01, LAY-02

1. Root `package.json` with workspaces and scripts. `uv init --bare` (or write `pyproject.toml` by hand), then `uv add fastapi uvicorn sqlalchemy pydantic email-validator` and `uv add --dev pytest httpx ruff`.
2. Scaffold `frontend/` with Vite's React-TS template, then add the libraries above with `npm install -w frontend`.
3. Scripts, all cross-platform (no `cd`, no inline `VAR=value`):
   - `dev`: `concurrently -n api,web "uv run uvicorn backend.app.main:app --reload --port 8000" "npm run dev -w frontend"`
   - `seed`: `uv run python -m backend.app.seed`
   - `test:backend`: `uv run pytest`
   - `gen:types`: `uv run python -m backend.app.main > frontend/openapi.json && openapi-typescript frontend/openapi.json -o frontend/src/api/schema.d.ts`
   - `test:backend`: `uv run pytest`
   - `test:frontend`: `npm run test -w frontend` (`tsc --noEmit && vitest run`, so a type mismatch with the backend fails the tests)
   - `test:e2e`: `playwright test`
   - `test`: `npm run gen:types && npm run test:backend && npm run test:frontend && npm run test:e2e`
4. `styles/tokens.css` and fonts, and an empty `App.tsx` showing the top bar, so `npm run dev` opens a styled page with no console errors.

Done when: `npm run dev` serves the page and `GET /api/health` (added in `main.py`, kept for the e2e server's readiness check) returns 200.

### Phase 1: Database and rules

Covers: REC-01, REC-02, REC-03, REC-04, REC-05, REC-06, RULE-01, RULE-02, RULE-03, RULE-04, RULE-05, RULE-06, RULE-07, RULE-08, RULE-09, RULE-10, RULE-11, RULE-12, RULE-13, RULE-14, SEED-01, SEED-02, SEED-03, SEED-04, SEED-05, SEED-06, SEED-07, SEED-08, SEED-09, SEED-10, SEED-11, SEED-12

1. `db.py` tables exactly as TECH_STACK's Database section, with `created_at`/`updated_at` set by the app.
2. `clock.py`.
3. `rules.py`, test first. Each rule gets its tests in `test_rules.py` before or alongside the code.
4. `seed.py`, with a fixed `random.Random(42)`. It writes stage histories through the same stage-change helper the rules use, so the seeded `stage_change` activities match the deals.
5. `main.py` lifespan: if the database file is new, create tables and seed.

Done when: `uv run pytest` passes `test_db.py`, `test_rules.py` and `test_seed.py`, and `npm run seed` builds a database twice in a row with the same rows (ignoring timestamps).

### Phase 2: API

Covers: RULE-05, RULE-06, RULE-07, RULE-08, RULE-13, RULE-15, ORG-01, CON-02, DEAL-01, DEAL-02, DASH-01, DASH-03, DASH-04, DASH-05, DASH-06, DASH-08, DASH-09, DASH-10, DASH-11, DASH-12, SRCH-02, SRCH-03, NFR-02

1. `queries.py` first: open deal, late deal, expected revenue, open follow-ups and visible activities, each defined once. Every router below uses these instead of writing its own filter.
2. `schemas.py` and the routers for organizations, contacts, deals and activities, thin over `rules.py` and `queries.py`.
3. `dashboard.py`: one function per figure, each a SQL aggregate built from `queries.py`; the endpoint assembles them.
4. `search.py`.

Done when: every endpoint in TECH_STACK's API table exists and `test_api_*.py`, `test_dashboard.py` and `test_search.py` pass.

### Phase 3: Frontend foundation

Covers: APP-01, APP-02, TBL-01, TBL-02, TBL-03, TBL-04, TBL-05, TL-01, TL-02, TL-03, FORM-01, FORM-02, FORM-03, TYPE-03, COL-02, SURF-02, SURF-03, SURF-04, STATE-04, LIB-01, LIB-02, LIB-05, LIB-06, LIB-07

1. `npm run gen:types`, then `api/client.ts`, `api/types.ts`, `api/keys.ts` and the hooks.
2. `lib/format.ts`, `lib/stages.ts`, `lib/pipeline.ts`, test first.
3. Shared components: `TopBar` (tabs from the router, "New deal" opens `DealForm`), `DataTable`, `RecordDialog` and fields, `ConfirmDialog`, `Timeline`, `ActivityDialog`, the pills and badges, `Skeleton`, `EmptyState`, `ErrorPanel`.

Done when: Vitest passes for `lib/` and the shared components.

### Phase 4: Organizations, Contacts, Deals

Covers: REC-05, RULE-10, RULE-14, ORG-01, ORG-02, CON-01, CON-02, CON-03, DEAL-01, DEAL-02, DEAL-03, LAY-04, LAY-05

1. The three list pages on `DataTable`, with "New", Edit, Deactivate (calls the preview first for organizations, so the confirmation can say "This will also make 4 contacts and 3 deals inactive."), Show inactive and Reactivate.
2. The three detail pages: header panel with key facts and actions; left third for fields and linked records, right two thirds for the timeline with "Log activity".
3. Contacts status filter as a Radix toggle group (All, Lead, Qualified, Customer), kept in the URL query (`?status=lead`) so refresh keeps it.
4. Deals table: late close date in `alert-text` with a "Late" badge.

Done when: the organizations, contacts, deals and activities e2e specs pass.

### Phase 5: Pipeline

Covers: RULE-01, RULE-02, RULE-09, PIPE-01, PIPE-02, PIPE-03, PIPE-04, PIPE-05, PIPE-06, LAY-06, LIB-04

1. `PipelinePage` reads `GET /api/deals`, groups by stage and sorts by `position`.
2. dnd-kit: `DndContext` with pointer and keyboard sensors, one `SortableContext` per column, `DragOverlay` for the lifted, tilted card.
3. On drop: compute `before_id` and `after_id` with `neighborsAt`, apply `applyMove` to the cached deals list at once (TanStack Query `onMutate`), call `POST /api/deals/{id}/move`, roll back and toast on error, invalidate on settle.
4. Column headers and the board header show figures from `columnTotals` and `boardTotals`, computed from the cache, so they change the moment a card drops.
5. Card menu "Move to stage" (keyboard path that doesn't need drag), "Add deal" row per column opening `DealForm` with the stage fixed.

Done when: `pipeline.spec.ts` passes, including keyboard moves and the rollback case.

### Phase 6: Dashboard

Covers: DASH-01, DASH-02, DASH-03, DASH-04, DASH-05, DASH-06, DASH-07, DASH-08, DASH-09, DASH-10, DASH-11, DASH-12, COL-03, COL-04, LAY-03, LIB-03

1. Heading with the serif date and the one-line summary.
2. `FigureStrip`: four tiles, two with Recharts sparklines, two with a thin bar split by stage.
3. `RevenueChart`: Recharts `LineChart`. Two series share the data: a solid one for complete months and a dashed one covering last month and this month, so only the last segment is dashed; the current month's tick reads "so far". Sea Green line with a light solid fill.
4. `DealsWonChart`: Recharts `BarChart` in Cerulean, the current month's bar at lower opacity.
5. `Funnel`: plain divs, widths proportional to the first step, share carried forward between steps.
6. `FollowUps` with Radix checkboxes (marking done calls `PATCH /api/activities/{id}` and invalidates the dashboard), and `RecentActivity`.

Done when: `dashboard.spec.ts` passes and the page matches `docs/mockups/c-ledger-dashboard.png` by eye.

### Phase 7: Global search, keyboard and polish

Covers: SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05, NFR-03, NFR-04, NFR-05, STATE-01, STATE-02, STATE-03

1. `GlobalSearch`: debounced query (150 ms) at 2+ characters, ARIA combobox with `aria-activedescendant`, grouped results, arrows, Enter, Esc, "No matches". A document `keydown` listener for `/` that ignores inputs, textareas, selects and contenteditable.
2. Keyboard pass over every screen: visible focus ring, dialogs return focus, table rows reachable and openable by Enter.
3. Loading skeletons, empty states and error panels on every screen.
4. axe scan of every screen; fix what it finds.

Done when: `search.spec.ts`, `a11y.spec.ts` and `smoke.spec.ts` pass, and `npm test` passes from a clean checkout.

### Phase 8: Hand-over

Covers: NFR-01, FEEL-01

1. `docs/STATUS.md`: how to install and run (`npm install`, then `npm run dev`, open http://localhost:5173), how to reset (`npm run seed`), how to test (`npm test`, needs Google Chrome installed), and what's done.
2. A quick run through every section in a real browser against the pipeline mockup and the dashboard mockup, noting anything off. The full end-to-end walk-through for success criterion 11 belongs to the Test stage, after this plan.

### Decisions

Choices the spec and tech stack leave open, made here so the build doesn't stall:

- **Python package path:** `backend/` and `backend/app/` are packages imported from the repo root (`backend.app.main:app`), so every command runs from the root with no `cd`.
- **Move body:** `before_id` is the deal directly above the dropped card in its new column, `after_id` the one directly below; either can be `null`. Position is their midpoint, or the neighbor's position minus or plus 1 when only one exists, or `1.0` in an empty column. If the gap is under 1e-6, renumber the column then retry. A move within the same stage changes only the position: no activity, no probability change.
- **Probability on edit:** when `PATCH` changes the stage, probability resets to the new stage's value unless the request also sends a probability different from the deal's current one, which means the person typed it. The form fills in the stage's probability when the stage dropdown changes, so what's shown is what's saved.
- **Won or Lost through `PATCH`:** sets close date to today, like a move, even if the body sends another date. The date can be edited in a later save.
- **Which activities show:** an activity shows only if it's active and every record it links to (contact, deal) is active. This one rule covers timelines, recent activity and follow-ups.
- **Reactivating a contact or deal on its own:** allowed even if its organization is still inactive; it clears `deactivated_with_org_id`. The organization shows with an "Inactive" pill on its page.
- **Stage-change entries:** `POST /api/activities` refuses `type: stage_change` with 422, and `PATCH` on one returns 409. Deactivate and reactivate work.
- **Expected revenue:** `value * probability / 100`, summed, then rounded to whole dollars once at the end.
- **Upcoming follow-ups:** all of them, soonest first, no cutoff. The seed has about 8.
- **Recent activity:** the latest 10 visible activities by `occurred_at`, ties broken by `id` descending.
- **E2e database:** the e2e backend's `webServer` command is `uv run python -m backend.app.seed && uv run uvicorn backend.app.main:app --port 8001`, with `ACCOUNTABLE_DB_PATH` set through Playwright's `env` option to a fixed path under the OS temp folder. Every run starts from a fresh seed. Tests run with one worker, and any test that changes data creates its own records with unique names, so order doesn't matter.
- **Shared read definitions:** "open", "late", "expected revenue", "open follow-up" and "which activities show" live once in `queries.py`. A router that needs one imports it; none writes its own filter.
- **API types:** generated from FastAPI's OpenAPI schema with `openapi-typescript`, not copied from `schemas.py` by hand. `npm test` regenerates them and type-checks the frontend, so drift fails the tests.
- **Query keys:** defined once in `api/keys.ts`. The pipeline board reads the deals list, so there's no separate pipeline key.
- **Splitting `rules.py` and `schemas.py`:** not in the MVP. When a new record type arrives, each becomes a package with one file per record.
- **Not doing:** an ORM, server-side paging, string-based ranks for card order, a test-only reset endpoint, or a CSS framework.

## Risks

Highest first.

1. **Pipeline drag-and-drop.** dnd-kit across six sortable columns, with an optimistic update, rollback and a keyboard path, is the hardest piece. Things that go wrong: cards jumping when the cache refetches mid-drag, wrong neighbors when dropping into an empty column or at the end, and the `DragOverlay` breaking focus. *Mitigation:* keep the drop math in `lib/pipeline.ts` as pure, unit-tested functions; don't refetch while a drag is active (`cancelQueries` in `onMutate`); e2e covers mouse drag, keyboard drag, the menu path, and rollback with a failed request.
2. **Dates and "today".** Late deals, overdue follow-ups, month buckets and the seed all depend on the server's local date. On the 1st of a month, "this month" has one day; around midnight the frontend and backend can disagree. *Mitigation:* one `clock.today()` in the backend, and the API returns `is_late`, `is_overdue` and relative day counts so the browser never works them out itself. Seed won deals for the current month on days `<= today`. Backend tests pin `today()` to dates including the 1st of a month and a 31st.
3. **The organization cascade and reactivation.** Getting `deactivated_with_org_id` wrong would bring back records that were deactivated on their own, or leave won deals out of revenue history. *Mitigation:* one transaction in `rules.py`, and tests for each mix: contact already inactive before the cascade, won and lost deals untouched, reactivation bringing back exactly the cascaded set.
4. **Dashboard figures matching the data.** Many aggregates with filters on active, stage, dates and probability are easy to get slightly wrong. *Mitigation:* `test_dashboard.py` builds a small known dataset by hand and checks every number; e2e compares what the page shows with `/api/dashboard` and with sums over `/api/deals`.
5. **Recharts details.** The dashed current-month segment and the lighter last bar need custom series and `Cell`s; sparklines need axes hidden and tooltips sized. *Mitigation:* do these in Phase 6 against the mockup screenshot; fall back to a lighter dashed reference line if the split series looks wrong.
6. **Windows and cross-platform commands.** Inline env vars, `cd` and `rm` in npm scripts break on Windows. *Mitigation:* the scripts above use none; env vars for e2e go through Playwright's `env` option; the database path is built with `pathlib`.
7. **E2e flakiness.** Fixed ports, a shared seeded database and animation timing can make tests flaky. *Mitigation:* `reuseExistingServer: false`, waiting on `/api/health` and on the Vite URL, one worker, unique record names, and asserting on visible text instead of timing.
8. **Contrast and brand.** Some brand fills fail contrast with white text (spec concern 3). *Mitigation:* every color comes from `tokens.css`; small text uses the `-text` shades; axe runs on every screen.
9. **One command to start.** `npm run dev` needs `npm install` first; `uv run` installs the Python side itself. *Mitigation:* `docs/STATUS.md` says "run `npm install` once, then `npm run dev`". If that counts as two commands, a `postinstall` isn't the answer; flag it to the student instead.
10. **Speed.** About 300 rows is small, but N+1 queries in list endpoints (counts per organization) could add up. *Mitigation:* list counts use one grouped query; a backend test times every `GET` on the seeded database.

## Proof

`npm test` runs all three suites and fails if any test fails.

IDs in brackets are the `docs/spec.md` requirements a test proves. Tests with no IDs check details from `docs/TECH_STACK.md` (404s, blank text stored as `null`) rather than a spec requirement. `docs/trace_matrix.md` lists every requirement with the phase that builds it and the tests that prove it.

### Backend unit tests (pytest, `backend/tests/`)

Each test gets its own temp database and a pinned `today()`.

- `test_db.py`
  - foreign keys are on; a deal with an unknown organization is refused [REC-04]
  - CHECKs refuse a bad stage, status or activity type, a negative value, a probability over 100, and an activity with neither contact nor deal [REC-03, REC-04, REC-06]
  - a second engine on the same file sees rows written by the first (data survives a restart) [REC-01]
- `test_rules.py`
  - a new deal takes its stage's probability and goes above the current top card [RULE-01, RULE-09]
  - moving to each stage sets that stage's probability [RULE-01]
  - a probability set by hand survives an edit that doesn't change stage, and resets on the next stage change [RULE-01]
  - `PATCH` with a new stage applies the same rules as a move, including the typed-probability exception [RULE-01, RULE-02, RULE-03]
  - a stage change writes one `stage_change` activity reading "Moved from Proposal to Negotiation", linked to the deal and its main contact, or the deal alone when there's no contact [RULE-02]
  - a move within the same stage writes no activity and keeps the probability [RULE-01, RULE-09]
  - Won sets close date to today and makes the main contact a customer; Lost sets close date to today [RULE-03, RULE-04]
  - moving out of Won leaves the contact a customer and keeps the close date [RULE-03]
  - `position_between` for top, bottom, middle and empty column; renumbering when the gap falls under 1e-6, keeping order [RULE-09]
  - organization deactivate preview counts active contacts and open deals only [RULE-10]
  - deactivating an organization makes it, its active contacts and its open deals inactive with `deactivated_with_org_id`, and leaves won and lost deals active [RULE-11]
  - reactivating it brings back exactly those records and clears the field; a contact deactivated on its own before the cascade stays inactive [RULE-14]
  - deactivating and reactivating a contact, deal or activity touches only that record and keeps every field and link [RULE-12, RULE-14]
  - an activity logged on a deal also links the deal's main contact, unless that contact is inactive; so does a stage change [REC-06, RULE-02, RULE-15]
  - a failure partway through a move or cascade leaves the database unchanged (transaction rolls back) [RULE-09, RULE-11]
- `test_api_organizations.py`, `test_api_contacts.py`, `test_api_deals.py`, `test_api_activities.py`
  - lists hide inactive records unless `include_inactive=true` [RULE-15]
  - 422 with the field name for each missing required field, bad email, negative value, probability out of range [REC-02, REC-03, REC-04, REC-06]
  - 404 for unknown ids on get, patch, deactivate and reactivate
  - blank optional text is stored as `null`
  - a website without a scheme gets `https://`; anything but an http or https address is a 422 [REC-02]
  - organization list counts and open pipeline value; contacts `?status=` filter; deals list `expected_revenue` and `is_late` [ORG-01, CON-02, DEAL-01, RULE-06, RULE-07]
  - detail responses include linked records and timelines newest first, without inactive activities or activities of inactive records [ORG-02, CON-03, DEAL-03, TL-01, RULE-13]
  - `stage_change` can't be created (422) or edited (409) [REC-06]
  - no `DELETE` route exists for any record [REC-01]
- `test_dashboard.py`, on a small hand-built dataset with a pinned date
  - revenue won and deals won per month for the last 6 months, including this month, with empty months as zero [DASH-08, DASH-09]
  - this month against last month for the two won tiles [DASH-03, DASH-06]
  - open pipeline value, open deal count, late count and expected revenue [DASH-04, DASH-05, RULE-05, RULE-06, RULE-07]
  - funnel: value reaching each open stage, never rising from New to Negotiation [DASH-10]
  - follow-ups split into overdue and upcoming with day counts; done ones and inactive ones left out [DASH-11, RULE-08]
  - recent activity is the latest 10, includes stage changes, leaves out inactive [DASH-12]
  - inactive deals drop out of every figure; a won deal of an inactive organization still counts [RULE-11, RULE-15]
  - marking a deal won shows up in this month's revenue and makes its contact a customer [RULE-03, DASH-03]
  - the summary line counts match the overdue follow-ups and late deals [DASH-01]
- `test_search.py`
  - under 2 characters returns nothing [SRCH-02]
  - matches organization names, contact names and emails, deal names and their organization's name, case-insensitive [SRCH-02]
  - at most 5 per type, grouped; inactive records left out [SRCH-02, SRCH-03]
- `test_seed.py`
  - about 15 organizations across 6 or more industries, about 50 contacts at every status, about 40 deals, about 150 activities [SEED-03, SEED-04, SEED-05, SEED-11]
  - every stage has at least 3 deals; won deals fall in at least 4 of the last 6 months; at least 4 late deals; values between $2,000 and $150,000 [SEED-06, SEED-07, SEED-09, SEED-10]
  - about 5 overdue and about 8 upcoming follow-ups [SEED-11]
  - one inactive organization with its contacts and open deals cascaded and at least one active won deal; one inactive contact and one inactive deal [SEED-12]
  - each deal's `stage_change` activities lead to its current stage [SEED-11]
  - seeding twice gives the same rows; `seed` on a changed database brings the sample data back [SEED-01]
- `test_speed.py`
  - every `GET` endpoint answers in under 200 ms on the seeded database [NFR-02]

### Frontend unit tests (Vitest and Testing Library)

- `lib/format.test.ts`: `money`, `moneyShort` (`$999`, `$85K`, `$1.2M`), `percent`, dates, `relativeDue` for overdue, today, tomorrow and in N days [TYPE-03, DASH-11]
- `lib/stages.test.ts`: six stages in order with the right probabilities, colors and open flag [RULE-01, PIPE-01]
- `lib/pipeline.test.ts`: `columnTotals` and `boardTotals` (Won and Lost left out of the board total), `neighborsAt` for top, middle, bottom and empty column, `applyMove` across columns and within one, and that it doesn't mutate its input [PIPE-02, PIPE-03, RULE-09]
- `components/DataTable.test.tsx`: search matches any text column; clicking a heading sorts, a second click reverses; inactive rows hidden until the switch is on, then shown with the pill and Reactivate; row click navigates [TBL-01, TBL-02, TBL-04, TBL-05, STATE-04]
- `components/RecordDialog.test.tsx`: required fields block saving and show their errors; a 422 from the server puts its message beside the right field; Esc closes; focus returns to the opener [FORM-01, FORM-02, NFR-03]
- `components/ConfirmDialog.test.tsx`: shows the cascade message; Cancel changes nothing [RULE-10]
- `components/Timeline.test.tsx`: newest first; stage-change entries have no Edit; follow-up date shown [TL-01, TL-02, TL-03]
- `components/GlobalSearch.test.tsx`: `/` focuses the box but not while typing in another field; nothing below 2 characters; results grouped; arrows and Enter open a result; Esc closes; "No matches" [SRCH-01, SRCH-02, SRCH-04, SRCH-05]
- `pages/Deals/DealForm.test.tsx`: changing the stage fills in its probability; the contact picker lists the chosen organization's contacts first [REC-05, RULE-01]
- `pages/Dashboard/Funnel.test.tsx`: step widths and the share carried forward [DASH-10]
- `pages/Dashboard/FollowUps.test.tsx`: overdue before upcoming, tags read "5 days overdue" and "in 2 days", ticking the box calls the mutation, and a failed save unticks it [DASH-11]
- `pages/Deals/DealsPage.test.tsx`: skeleton blocks while loading, the empty line with a button to add the first deal, and an error panel whose "Try again" loads the page [STATE-01, STATE-02, STATE-03]

### End-to-end tests (Playwright, Google Chrome, `e2e/`)

Every test fails on any console error. [NFR-05]

- `smoke.spec.ts`
  - `/` opens the dashboard with sample data [SEED-01, NFR-01]
  - every section and a detail page of each kind loads with data in under a second [APP-01, NFR-02]
  - refresh and the back button keep the current screen [APP-02]
- `organizations.spec.ts`
  - add an organization, find it with the table search, sort by name both ways, edit it [ORG-01, TBL-01, TBL-02, TBL-03, FORM-01]
  - deactivate an organization with contacts and open deals: the confirmation states the counts; after confirming, they're gone from the tables, the pipeline and the dashboard, and its won deal still counts [RULE-10, RULE-11, RULE-15]
  - Show inactive reveals them greyed out; Reactivate brings back the organization with the same contacts and deals [TBL-04, STATE-04, RULE-14]
  - changes survive a page refresh [REC-01]
- `contacts.spec.ts`
  - status filter shows only leads, qualified or customers, and survives a refresh [CON-02]
  - add a lead, edit it, deactivate and reactivate it [CON-01, TBL-03, RULE-12, RULE-14]
  - detail page shows the organization link and the contact's deals [CON-03, TBL-05]
- `deals.spec.ts`
  - add a deal from the top bar's "New deal"; it shows in the table and at the top of its pipeline column [APP-01, DEAL-01, RULE-09]
  - a late deal shows the "Late" badge in the table [DEAL-02, RULE-06]
  - setting a probability by hand shows in the table and the expected revenue changes [RULE-01, RULE-07]
  - detail page shows organization, contact and timeline [DEAL-03]
- `activities.spec.ts`
  - log a note, call and email on a contact and on a deal; each appears at the top of the timeline, and the deal's appears on its main contact's timeline too [REC-06, CON-03, DEAL-03, TL-01]
  - an activity with a follow-up date shows on the dashboard; ticking it done removes it [DASH-11, RULE-08]
  - edit an activity; deactivate it and it leaves the timeline and recent activity [TL-03, RULE-12, RULE-15]
- `pipeline.spec.ts`
  - six columns including Won and Lost [PIPE-01]
  - drag a card to another column: the column and board totals change at once; the deals table shows the new stage and probability; the timeline has "Moved from X to Y" [PIPE-02, PIPE-03, PIPE-06, RULE-01, RULE-02]
  - drag a card higher in its own column; after a refresh it's still there [RULE-09]
  - move a card by keyboard (space, arrows, space) and by the "Move to stage" menu [NFR-03, LIB-04]
  - drag a deal to Won: its main contact is now a customer, and the dashboard's revenue this month rises by its value [RULE-03, DASH-03]
  - "Add deal" in a column creates a deal at that stage [PIPE-05]
  - late cards are tinted and read "Late, <date>" [PIPE-04]
  - with the move request forced to fail, the card goes back and an error shows [PIPE-06]
- `dashboard.spec.ts`
  - the four tiles, the line chart, the bar chart, the funnel, follow-ups and recent activity are all there [DASH-02, DASH-08, DASH-09, DASH-10, DASH-11, DASH-12]
  - the tiles and funnel match `/api/dashboard`, and open pipeline value matches the sum of open deals from `/api/deals` [DASH-03, DASH-04, DASH-05, DASH-06, DASH-10]
  - the current month is labelled "so far" [DASH-08]
  - follow-up and recent-activity rows link to their records [DASH-11, DASH-12]
- `search.spec.ts`
  - `/` focuses the search box from any screen [SRCH-01]
  - typing finds an organization, a contact by email and a deal by its organization's name; arrows and Enter open the result [SRCH-02, SRCH-04]
  - Esc closes; nonsense text shows "No matches"; an inactive record isn't found [SRCH-03, SRCH-04, SRCH-05]
- `a11y.spec.ts`
  - axe finds no violations (contrast, labels, roles) on every screen and in the open add dialog [NFR-04]
  - a deal can be added, edited and deactivated with the keyboard alone, and focus is visible at each step [NFR-03]
  - dialogs trap focus and return it when closed [NFR-03]
