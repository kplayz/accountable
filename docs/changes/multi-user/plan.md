# Plan: sign-in, search and a user menu

This plan builds `intent.md` to the spec as it stands on this branch. The Design commit has already updated `docs/spec.md` and the area files, so the spec says what to build and this plan says how. Spec numbers such as 3.12, R25 and Q9 refer to it.

The work is split into ten parts. Each part owns its files, and no file belongs to two parts, so each part can go to its own agent. A part can have steps in more than one phase. The phases set the order: sign-in and the database first, then search, then the user menu.

## Files that change

### What the parts share

Parts that run side by side build against these from the start. A part that needs something more from another part's file asks that part for it, and doesn't edit the file itself.

- **API shapes:** as in spec 3.4, including `created_by` and `updated_by` as `{ "id", "name" }` or null, `GET /api/me` and `GET /api/search`.
- **The setup:** `settings.Setup` says which sign-in (`local` or `supabase`), which database (a SQLite path or a Postgres URL), whether the backend answers only 127.0.0.1 and localhost (Q7), and where the built frontend is, if it serves it. `settings.local()` builds the local one and never reads a Supabase setting. `settings.supabase()` reads the three settings, and refuses to start with the names of any that are missing, never their values.
- **People:** `db.people` (3.3), and `seed.MADE_UP_PEOPLE`, the four made-up people with fixed UUIDs: Priya Shah, Sam Okafor, Lena Fischer, and jordan@accountable.example with no display name. Their emails are at `accountable.example`.
- **Stamps:** `db.added_by(person_id)` gives `created_by`, `updated_by`, `created_at` and `updated_at` for an insert. `db.changed_by(person_id)` gives `updated_by` and `updated_at` for an update. `updated_at` no longer changes by itself on every UPDATE (Risk 6).
- **The signed-in person:** `auth.CurrentPerson`, a FastAPI dependency giving `SignedIn(id, name, email)`. The sign-in check itself runs as middleware, before anything else (Risk 4).
- **Frontend:** `src/api/session.ts` exports `useSession()`, `signOut()` and `accessToken()`. `src/api/me.ts` exports `useMe()` and `useToday()`. The stand-in's sign-in is kept in `localStorage` as `accountable-session`, holding `{ "token" }`. Supabase's client keeps its own key.
- **End-to-end:** `e2e/fixtures.ts` signs each test in as Priya Shah, unless the test opts out with `signedIn: false`, and offers `signInAs(page, person)`.

### Part 1. Backend core: setups, database, migrations and serving

- `pyproject.toml`, `uv.lock`: four new dependencies, each needed for something the spec requires:
  - `alembic`: SQLAlchemy has no construct for ALTER TABLE, and Alembic is SQLAlchemy's own migration tool. It adds columns on SQLite and Postgres without SQL text, keeps the record of which migrations have run, and can write the Postgres SQL without a server, which the tests use (Risk 16).
  - `psycopg[binary]`: SQLAlchemy needs a driver to reach Postgres.
  - `pyjwt[crypto]`: checks ES256 and RS256 signatures, expiry and audience. That's security code, where a mature library beats our own. `[crypto]` brings `cryptography`, which also makes the stand-in's key.
  - `tzdata`: Windows has no time zone database, so `TEAM_TIME_ZONE` can't be tested here without it (Risk 3).
- `backend/settings.py`: `Setup`, `local()` and `supabase()` as above. `supabase()` turns Supabase's `postgresql://` URL into `postgresql+psycopg://` (Risk 9). `today()` uses `ACCOUNTABLE_TODAY` only in the local setup, then `TEAM_TIME_ZONE` if set, then the computer's date (R24).
- `backend/db.py`:
  - the `people` table, `created_by` and `updated_by` → people on the four kinds of record, with an index each (3.3)
  - no `onupdate` on `updated_at`, and the `added_by` and `changed_by` stamps
  - `make_engine(setup)` for SQLite as now, or for Postgres with a small pool and `pool_pre_ping` (Risk 10)
  - for a request that writes on Postgres, `get_conn` takes `pg_advisory_xact_lock` as its transaction starts (3.1)
  - in Phase 2, SQLite connections get Python's `str.lower` as `lower`, so case is ignored for letters with accents too (R27, Risk 8)
- `backend/migrate.py` (new): brings a database up to date as the backend starts (3.1, 3.3). On SQLite it runs with foreign keys off and checks `PRAGMA foreign_key_check` before it commits (Risk 1). A database from before migrations gets `0001` stamped, then the rest run. A new database also gets the sample data, in the same transaction. On Postgres it takes the same advisory lock, so two starting copies take turns. It loads Alembic's scripts once per process (Risk 15).
- `backend/migrations/env.py` (new): runs on the connection it's given, inside its transaction, in batch mode, or writes SQL in offline mode for the tests.
- `backend/migrations/versions/0001_tables.py` (new): the four tables as they are on `main`, written out in full.
- `backend/migrations/versions/0002_people.py` (new): `people`, plus `created_by` and `updated_by` with their indexes.
- `backend/migrations/versions/0003_row_level_security.py` (new): on Postgres only, row level security on every table, `alembic_version` included (Q10).
- `backend/main.py`: `create_app(setup)`. It brings the database up to date, checks the host only when the setup is local-only, installs the sign-in check (`auth.install`), adds the routers (sign-in in Phase 1, search in Phase 2), and when the setup names a built frontend, serves it as 3.13 says. That means the files, `index.html` for any other address, and a JSON 404 for an unknown `/api/...` address, with no path outside `frontend/dist`. `backend.main:app` stays the local setup, for `npm run dev` and the end-to-end tests.
- `backend/serve.py` (new): `uv run python -m backend.serve` starts the Supabase setup on all addresses at `PORT`, as on Render. `--live` starts it on 127.0.0.1:8080 with the host check. The host lives here, not in `package.json`, so no script names `0.0.0.0`.
- `backend/seed.py`: `MADE_UP_PEOPLE` go in first. Every record and activity names one of them as who added and last changed it, and each automatic entry names who made the change (3.8). `reset` drops every table, `alembic_version` included, then runs the migrations and adds the sample data under the write lock. It only ever uses `settings.local()`. The stand-in's key isn't touched, so a signed-in person stays signed in.
- `package.json` (root): `build` (`npm run build -w frontend`), `start` (`uv run python -m backend.serve`), `live` (`npm run build && uv run --env-file .env python -m backend.serve --live`), and the description, which no longer says "local".
- `render.yaml` (new): one free web service. Build `npm ci && npm run build`, start `npm start`, health check `/api/health`, and the four settings with `sync: false` (3.13).
- `.env.example` (new): the three Supabase settings with placeholders.
- `backend/tests/conftest.py`: the `engine` fixture runs the migrations instead of `create_all`. `client` is signed in as Priya Shah through `POST /api/local/sign-in`. A new `sign_in_as(person)` fixture switches the client to another made-up person. `anonymous_client` sends no token.
- `backend/tests/test_startup.py`, `test_seed.py`, `test_commands.py`, `test_speed.py`, `fullsize.py`: updated for the migrations, the people and the new scripts. `test_seed.py`'s 1.17s test gets quick (Q11).
- `backend/tests/test_setups.py` (new), `test_migrations.py` (new), `test_postgres.py` (new), `test_serving.py` (new): see Proof.

### Part 2. Backend sign-in

- `backend/auth.py` (new):
  - Supabase's keys: fetched from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` with the standard library, kept, and fetched again when a token names a key that isn't there, at most once every 30 seconds (Risk 12).
  - The stand-in's key: a P-256 key in `stand-in-key.pem` beside the local database, made on first use. The stand-in's tokens last 30 days.
  - `check_token`: the signature, the expiry, the audience `authenticated`, the issuer, and no anonymous sign-ins (`is_anonymous`), the same way for both kinds of token (3.12).
  - The person's name, from the token's `user_metadata`. The key it reads is confirmed in step 1.0 (Risk 7).
  - `install(app, setup)`: middleware that refuses every `/api/...` request without a valid token with 401 and `{"detail": "Sign in to continue."}`, apart from `/api/health`, `/api/sign-in-settings` and, with the stand-in, `/api/local/sign-in` (Q9).
  - `ensure_person`: keeps `people` up to date from the token (R26). It reads first, and writes only when something has changed, in its own short write transaction (Risk 5).
  - `CurrentPerson`.
- `backend/api/sign_in.py` (new): `GET /sign-in-settings`, `GET /me` (with `today`) and `POST /local/sign-in`. The last is added only in the local setup, so it doesn't exist against Supabase.
- `backend/tests/test_sign_in.py` (new), `test_tokens.py` (new), `test_people.py` (new): see Proof.

### Part 3. Backend records: who added and changed each record

- `backend/who.py` (new): the joins that give `created_by` and `updated_by` as `{ id, name }`, where the name is the display name, or the email when there's none (R26).
- `backend/schemas.py`: `PersonRef`, plus `created_at`, `created_by`, `updated_at` and `updated_by` on every record and timeline entry the API sends. The request models already ignore fields they don't know, so a `created_by` sent in a request is dropped.
- `backend/rules.py`: `change_stage`, `make_customer` and `drop_main_contact_elsewhere` take the person and stamp what they change, including the automatic entries they add (R25). `place` writes the positions of the other cards without stamping them, so moving a card changes only that deal's "last changed".
- `backend/timeline.py`: the people on each entry.
- `backend/api/organizations.py`, `contacts.py`, `deals.py`, `activities.py`: each save takes `CurrentPerson` and stamps the record. An edit stamps it only when a value actually changes (R25).
- `backend/api/dashboard.py`: its recent activity gets the people through `timeline.py`. It changes only if its tests show it needs to.
- `backend/tests/test_who.py` (new): see Proof.
- `backend/tests/test_records.py`: its 1.12s test sets the clock instead of waiting for it (Q11). The other record tests change only where they compare whole response bodies.

### Part 4. Backend search

- `backend/api/search.py` (new): `GET /api/search?q=` (R27, 3.4).
  - It trims `q`, then matches `lower(name)` against the lowered text with SQLAlchemy's `contains(..., autoescape=True)`, so `%` and `_` match only themselves.
  - Each group has a count and its first 5. Names that start with the text come first, then the rest, each by lowered name and then id.
  - The details: an organization's industry, a contact's organization, and a deal's organization and stage.
  - Its response models stay in this file, so `schemas.py` keeps one owner.
- `backend/tests/test_search.py` (new): see Proof.

### Part 5. Frontend: the app shell and signing in

- `frontend/package.json`, `package-lock.json`: two new dependencies.
  - `@supabase/auth-js`: Supabase's own auth client, the auth part of `supabase-js` without its database, storage and realtime clients. Its only dependency is `tslib`. It signs in, keeps the session, and renews the token before it runs out, across tabs, which is what a hand-written `fetch` version would have to get right.
  - `@radix-ui/react-dropdown-menu`: spec 3.5 names Radix's dropdown menu for the menu under your initials.
- `frontend/vite.config.ts`: both new packages in `optimizeDeps.include`.
- `src/api/session.ts` (new):
  - It reads `/api/sign-in-settings`.
  - The stand-in signs in with `POST /api/local/sign-in`. Against Supabase, the client is loaded with a dynamic `import()` the first time it's needed, so it never loads with the stand-in (Q1).
  - `accessToken()` gives the token, and `signOut()` ends the sign-in, with Supabase too, and runs `queryClient.clear()`.
- `src/api/me.ts` (new): `useMe()` and `useToday()`, from `/api/me`.
- `src/api/client.ts`: adds `Authorization: Bearer` to every request. A 401 ends the sign-in in this browser.
- `src/app/SessionGate.tsx` (new): shows only the page background while it reads a saved sign-in, then the sign-in screen or the app at the same address (2.8, 3.5).
- `src/app/SignInScreen.tsx` (new): the Supabase form and the stand-in's list (2.8, 3.6).
- `src/main.tsx`: wraps the app in `SessionGate`. In Phase 3 it starts following the device's theme.
- `src/app/TopBar.tsx` (new, Phase 2): the search box on the left, and in Phase 3 the menu on the right (2.3, 3.6).
- `src/app/Layout.tsx`: the top bar above the main area (Phase 2).
- `src/app/Sidebar.tsx`, `Sidebar.test.tsx`: the "Dark mode" switch goes (Phase 3).
- `src/test/api.ts`, `render.tsx`, `setup.ts`: a default answer for `GET /me`, with Priya Shah and a today of 2026-12-03, a signed-in session for component tests, and `localStorage` cleared between tests.
- Tests: `src/api/session.test.ts` (new), `src/api/client.test.ts`, `src/app/SessionGate.test.tsx` (new), `src/app/SignInScreen.test.tsx` (new), `src/app/TopBar.test.tsx` (new), `src/app/router.test.tsx`.
- `e2e/sign-in.spec.ts` (new).

### Part 6. Frontend records: who added it, and today

- `src/api/types.ts`: `PersonRef`, and the four new fields on records and timeline entries.
- `src/components/AddedBy.tsx` (new): "Added by Priya Shah on Dec 3, 2026", "Last changed by …", or only "Added on …" for a record from before sign-in (2.3, 3.6).
- `src/pages/OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx`: `AddedBy` at the bottom of the details.
- `src/components/Timeline.tsx`: the person's name after the time, after a "·", and today from `useToday()`.
- `src/components/RecordLists.tsx`, `src/pages/DealsPage.tsx`, `PipelinePage.tsx`, `DashboardPage.tsx`: today from `useToday()`, never the browser's own date (R24).
- `src/lib/dates.ts`: no more default of the browser's date for `today`, so nothing falls back to it by accident.
- `src/test/records.ts`: sample records with people.
- Tests: `src/components/AddedBy.test.tsx` (new), `Timeline.test.tsx`, `src/lib/dates.test.ts`, and the page tests of the pages above.
- `e2e/who.spec.ts` (new).

### Part 7. Frontend search

- `src/api/search.ts` (new): the response types, and `useSearch(text)`, a query keyed by the trimmed text, so the list only ever shows the answer for the latest text (2.9).
- `src/app/Search.tsx` (new): the box, its list (cmdk with its own filtering off, since the backend filters), the groups and totals, the arrow keys, Enter, Escape, clicking elsewhere, and Ctrl+K or ⌘K unless a dialog is open. A live region announces the number of results.
- `src/lib/highlight.ts` (new): splits a name into the parts before, in and after the match, for the semibold part.
- `src/lib/shortcut.ts` (new): "Ctrl K" or "⌘K", and which key counts, on a Mac or not.
- Tests: `src/app/Search.test.tsx`, `src/lib/highlight.test.ts`, `src/lib/shortcut.test.ts` (all new).
- `e2e/search.spec.ts` (new).

### Part 8. Frontend menu and theme

- `src/components/ui/dropdown-menu.tsx` (new): shadcn's dropdown menu, restyled to the brand.
- `src/app/UserMenu.tsx` (new):
  - The initials circle, named "Account menu for" and your name.
  - Your name and email.
  - Theme as a radio group with a tick by the choice. Choosing a theme keeps the menu open.
  - Sign out.
- `src/lib/initials.ts` (new): initials from the name, or the email's first two letters (2.8).
- `src/lib/theme.ts` (new): reads, applies and saves `light`, `dark` or `system`, treating anything else as system, and follows `prefers-color-scheme` while System is chosen (2.7, 3.5).
- `frontend/index.html`: the script before the page draws handles System and anything unknown through the device's setting.
- `src/app/ThemeToggle.tsx`, `ThemeToggle.test.tsx`: deleted.
- `src/app/savedMode.test.tsx`: deleted. Its tests of the script move to `src/app/themeScript.test.tsx` (new), with System added.
- Tests: `src/app/UserMenu.test.tsx`, `src/lib/initials.test.ts`, `src/lib/theme.test.ts` (all new).
- `e2e/dark-mode.spec.ts`: deleted. Replaced by `e2e/theme.spec.ts` (new).

### Part 9. End-to-end harness

- `e2e/fixtures.ts`: each test signs in by getting a stand-in token from the e2e backend and putting it in the browser's storage through Playwright's `storageState`, for both 5180 and 5181. `addInitScript` would put it back after every load and undo a sign-out (Risk 22).
- `e2e/helpers.ts`: `apiGet` and `apiSend` send a token.
- `e2e/accessibility.spec.ts`: axe on the sign-in screen (Phase 1), the open search list (Phase 2) and the open menu (Phase 3), in both modes. The sidebar's Tab order loses "Dark mode" (Phase 3).
- `e2e/screens.spec.ts`: the sign-in screen and the top bar fit at 1280 by 720.
- `e2e/speed.spec.ts`: signs in on the production build.
- `e2e/playwright.config.ts`: no change expected. The backend runs `backend.main:app`, the local setup, and the stand-in's key lands beside `E2E_DB` in `e2e/.tmp/`.

### Part 10. Docs and agents

- `docs/STATUS.md`: what each phase finished, what's left, and "Install and run" with `npm run live` and `.env`.
- `docs/spec.md` and `docs/specs/*.md`: wherever the build settles something the spec leaves open, or turns out differently. Expected now:
  - `frontend.md`: `@supabase/auth-js` is the choice.
  - `database.md`: Alembic, and SQLite's foreign keys being off while migrations run.
  - `api.md`: signed out, an `/api/...` address that isn't a route also gets 401.
  - `sign-in.md`: the metadata key for the name, the issuer check, and the stand-in's 30 days.
  - `architecture.md` 3.2: `serve.py`, `migrate.py` and `who.py`.
- `docs/TECH_STACK.md`: Supabase and Render are now, not later.
- `.claude/agents/ui-check.md`: sign in by clicking a made-up person, and pick the theme in the menu instead of the sidebar switch.
- `AGENTS.md`: one line that `npm run live` reaches Supabase with the owner's data, so run it only when asked.

Nothing changes in `.github/workflows/ci.yml`, `lefthook.yml`, `.gitignore` (it already ignores `.env`, `data/`, `*.pem` and `dist/`), `eslint.config.mjs` or `.gitleaks-worktree.toml`.

## Order of work

Each phase ends at a gate. Phases 2 and 3 start only once the gate before them passes.

### Phase 1: sign-in and the database

1.0 **The owner, by hand, before the code counts on it:**

- In Supabase, turn off new sign-ups, check the JWT signing keys are asymmetric, and add one person with a display name.
- Say which `user_metadata` key the display name went into, and whether the "Add user" dialog could set it or it needed the SQL editor (Risk 7).
- Fill in `.env` from `.env.example`. Agents can't edit `.env`.

1.1 **Foundations**, Parts 1 and 5 side by side, both short:

- Part 1: the new Python packages, `Setup`, the tables, the stamps, `MADE_UP_PEOPLE`, the migrations, `migrate.py`, and `conftest.py`'s `engine` fixture.
- Part 5: the new npm packages and `vite.config.ts`.

1.2 **Side by side:**

- Part 1: the Postgres engine and the advisory lock, `serve.py`, serving the built frontend, the scripts, `render.yaml`, `.env.example`, the seed's people, and its tests. Once Part 2's route is in, it wires `auth.install` and the sign-in router into `main.py`, and signs `conftest.py`'s `client` in.
- Part 2: `auth.py`, `api/sign_in.py`, and their tests.
- Part 3: R25 through the rules, routes, timelines and schemas, and `test_who.py`.
- Part 5: `session.ts`, `me.ts`, the client, `SessionGate`, `SignInScreen`, `main.tsx`, the test helpers, and `sign-in.spec.ts`. That spec covers signing in, staying signed in and signed-out pages. Signing out comes in Phase 3 with the menu.
- Part 6: who added it on record pages and timelines, today from `/api/me`, and `who.spec.ts`.
- Part 9: signed-in fixtures, helpers with tokens, axe on the sign-in screen, and the speed check signed in.

1.3 **Gate:**

- `npm run check` passes, and no unit test takes over a second (`uv run pytest --durations=10`, and Vitest's per-test times).
- The owner runs `npm run live`. On the first start, Supabase gets its tables and the sample data. The owner signs in as the person from 1.0, sees the sample data with the made-up people as who added it, adds a record, and sees their own name on it.
- The owner pushes the branch to Render and signs in there (Risk 11).
- Part 10 updates STATUS.md and the spec.

### Phase 2: search

2.0 **The owner:** run `select lower('ZOË Ltd')` in Supabase's SQL editor and say whether it gives `zoë ltd` (Risk 8).

2.1 **Side by side:**

- Part 4: `api/search.py` and `test_search.py`.
- Part 7: `Search.tsx`, `search.ts`, `highlight.ts`, `shortcut.ts`, their tests, and `search.spec.ts`.
- Part 1: the SQLite `lower` in `db.py`, and the search router in `main.py`.

2.2 Part 5: `TopBar.tsx` with the search box, and the top bar in `Layout.tsx`. Part 9: axe on the open search list, and the top bar in the 1280 by 720 check.

2.3 **Gate:** `npm run check` passes. On `npm run live`, "zoë" finds an organization saved as "ZOË" on Postgres. Part 10 updates STATUS.md.

### Phase 3: the menu under your initials

3.1 Part 8: `theme.ts`, `initials.ts`, `dropdown-menu.tsx`, `UserMenu.tsx`, the script in `index.html`, the theme tests, and `theme.spec.ts`. `ThemeToggle` and `dark-mode.spec.ts` go.

3.2 Part 5: `UserMenu` on the right of the top bar, the switch out of the sidebar, `main.tsx` following the device's theme, and the sign-out tests in `sign-in.spec.ts`.

3.3 Part 9: axe on the open menu, and the sidebar's Tab order. Part 10: `ui-check.md`.

3.4 **Gate:** `npm run check` passes. ui-check runs on `npm run dev` and reports nothing broken or off-brand on the sign-in screen, the search list or the menu. On `npm run live`, the owner checks the console stays clean through signing in, a page refresh and signing out (Risk 13). Part 10 finishes STATUS.md and the spec.

Deploy then follows AGENTS.md: the reviewer, the fixes, `docs/IMPROVE.md`, then the merge.

## Risks

1. **A migration that rebuilds a table on SQLite deletes the rows that depend on it.** SQLite can't add a foreign key column with a plain ALTER, so Alembic's batch mode copies the table, drops the old one and renames the copy. With foreign keys on, dropping `organizations` cascades to its deals.
   - Tried: with one organization and one deal, batch-adding `created_by` to `organizations` left 0 deals. With foreign keys off for the migration, the deal stayed, `PRAGMA foreign_key_check` came back empty, and deleting the organization afterwards, with foreign keys on, still cascaded to the deal.
   - So `migrate.py` runs SQLite migrations on a connection with foreign keys off, set before the transaction starts, since SQLite ignores the setting inside one. It refuses to commit unless `foreign_key_check` is empty. `test_migrations.py` checks that a database from before this change keeps every row.
2. **Alembic's plain `add_column` with a foreign key fails on SQLite.**
   - Tried: "No support for ALTER of constraints in SQLite dialect".
   - So `0002` uses batch mode, which on Postgres comes out as plain `ALTER TABLE ... ADD COLUMN` and `ADD CONSTRAINT` (tried, in offline mode).
3. **Windows has no time zone database.**
   - Tried: `ZoneInfo("America/New_York")` raises `ZoneInfoNotFoundError` in this repo's Python.
   - So `tzdata` is a dependency. Render's Linux has the zones anyway.
4. **FastAPI reads a JSON body before it runs a route's dependencies.** A malformed body with no token would get 422 before 401, against "before anything else is checked" (3.4).
   - So the sign-in check is middleware.
   - A side effect: signed out, an `/api/...` address that isn't a route also gets 401. Signed in, it gets 404.
   - `test_sign_in.py` sends a malformed body with no token and expects 401.
5. **Writing `people` during a read on SQLite can fail with "database is locked".** A read transaction starts with a plain BEGIN, and SQLite can't turn it into a write once another connection has written (the comment in `db.py`).
   - So `ensure_person` reads first, and writes only when something changed, in its own transaction that takes the write lock up front. On Postgres, that write takes the advisory lock.
6. **`onupdate=utcnow` stamps every UPDATE**, including the cards that `place` shifts to make room, which R25 says don't count.
   - So stamps are explicit, through `db.changed_by`. `test_who.py` moves a card and checks that the cards around it keep their "last changed".
7. **Which key holds the display name is unconfirmed.**
   - Supabase's docs show tokens carry `user_metadata`, and their example uses `name`. The dashboard's Display name column is thought to read `display_name`.
   - It's also unclear whether the "Add user" dialog can set a display name at all, or whether it takes the SQL editor. If it takes the SQL editor, spec 3.13's "added with an email, a password and a display name" needs a line on how.
   - Step 1.0 settles it, and only `auth.py` reads the key.
8. **Postgres's `lower()` depends on the database's locale.** Under a plain C locale, it lowers only A to Z, so "ZOË" wouldn't match "zoë" (R27).
   - Tried on SQLite: Python's `lower` registered as `lower` makes "zoë" find "Zoë" and "ZOË" but not "Zoe", and `contains(autoescape=True)` makes `%` and `_` match only themselves. On Postgres the same query compiles to `lower(name) LIKE ... ESCAPE '/'`.
   - Step 2.0 checks Supabase. If it only lowers ASCII, `search.py` uses an ICU collation on Postgres only, and `test_postgres.py` checks the SQL.
9. **Supabase's connection string starts `postgresql://`, which SQLAlchemy gives to psycopg2**, not the psycopg we install.
   - So `settings.supabase()` rewrites the scheme, and `test_setups.py` checks it.
10. **Supabase's session pooler limits connections and drops idle ones.**
    - So the pool is small (3, plus 2 overflow) with `pool_pre_ping`. The free plan's pause (3.13) shows as a failed start, and `serve.py` says what failed without printing `DATABASE_URL`.
11. **Render's native Node runtime may not have uv or Python 3.12**, and `npm ci` runs `uv sync`.
    - Found out by the first deploy at the end of Phase 1. If uv is missing, the build command installs it first.
    - Render's health check may not send the onrender.com host, so the Supabase setup on Render has no host check (Q7 asks for one only on a computer).
12. **Unknown key ids could make the backend fetch Supabase's keys on every request.**
    - So it fetches again at most once every 30 seconds. Supabase's edge caches the key set for 10 minutes and advises making a standby key 20 minutes before use, so a new key is published well before tokens use it.
13. **`@supabase/auth-js` can write console warnings, against Q6**, and the end-to-end tests never run it, since they use the stand-in.
    - So the client is made once, in `session.ts`, so React's StrictMode doesn't make a second. The person comes from `/api/me`, not from the stored session's `user`, which is what some versions warn about.
    - Step 3.4 checks the console by hand on `npm run live`.
14. **Loading the Supabase client with the stand-in would break Q1.**
    - It's only imported when the sign-in settings say `supabase`. The end-to-end tests already fail on any request that leaves the computer.
15. **Q11 isn't true yet, and this change adds work to every test.**
    - Measured today: `test_seed.py::test_reset_waits_for_a_save_the_running_app_makes_at_the_same_moment` takes 1.17s and `test_records.py::test_created_and_updated_times_are_set_and_updated_changes_on_edit` 1.12s. STATUS.md says Vitest's slowest took about 2s.
    - New costs: Alembic loading its scripts and running migrations on each test's database, and signing tokens.
    - Tried: the probe's upgrade took 0.02s, and making 20 P-256 keys took under 10ms.
    - So scripts load once, test keys are P-256, and each gate measures the slowest tests.
16. **CI never reaches Postgres.**
    - Tried: Alembic's offline mode writes the Postgres SQL, row level security included, with no server. `test_postgres.py` checks it, along with the compiled advisory lock and the search SQL.
    - The rest is checked by hand with `npm run live` at each gate.
17. **Agents can't edit `.env` or run a command that names it** (the `.env` hook).
    - The owner fills it in at step 1.0. `npm run live` names `.env` only inside `package.json`, so the command typed doesn't trip the hook. No step asks an agent to run `uv run --env-file .env` itself.
18. **The made-up people on Supabase.** They exist there only as who added the sample records (3.8), with fixed UUIDs that Supabase's random ones won't collide with. Nobody can sign in as them there.
19. **Two copies of the app starting at once on Postgres**, as during a Render deploy. Both run `migrate.py` under the advisory lock, so the second finds nothing left to do.
20. **Parallel agents drifting apart.** Parts that run side by side build against "What the parts share", and each gate runs the whole check. A part never edits another part's file. It asks that part's owner.
21. **A sign-in that ends mid-test.** The stand-in's tokens last 30 days and no test runs that long. Tests of an expired or refused token make their own.
22. **Signing in through `addInitScript` puts the token back after every load**, so a test of Sign out would sign straight back in. The fixtures use `storageState`, which sets storage once, when the context starts.

## Proof

### pytest

Every test uses its own SQLite database, never reads `.env` and never reaches Supabase. `backend/tests/` holds:

**Setups and the database**

- `test_setups.py` (new):
  - With all three Supabase settings in the environment, the local setup still uses SQLite and the stand-in.
  - `settings.supabase()` refuses to start with each setting missing, names it, and doesn't print the others' values.
  - The `postgresql+psycopg://` rewrite.
  - Nothing but `npm run live` names `.env`.
  - `npm run seed` never reads `DATABASE_URL`.
  - "Today" with `TEAM_TIME_ZONE` set to a zone already in tomorrow, and without it (R24).
- `test_migrations.py` (new):
  - A new database gets every table and the sample data in one transaction.
  - A database made with `main`'s tables keeps every row, gains `people` and the new columns empty, and has no dangling foreign keys.
  - Running the migrations twice changes nothing.
  - A start that fails halfway leaves nothing behind.
- `test_postgres.py` (new): from Alembic's offline SQL and SQLAlchemy's compiled SQL:
  - row level security on all six tables
  - the advisory lock for writes and not for reads
  - the search query's escaping
- `test_serving.py` (new), with a small hand-made `dist` folder:
  - the files at their own addresses
  - `index.html` for `/deals/12` and any other address
  - a JSON 404 for `/api/nope`
  - no file outside `dist` reachable through `..`
- `test_startup.py`: the host check only where the setup is local-only (Q7), and the existing startup tests on top of the migrations.
- `test_commands.py`:
  - `dev`, `test:e2e` and `live` keep the backend on 127.0.0.1, and no script names `0.0.0.0`
  - `start` and `live` run `backend.serve`
  - no script sets a variable inline (Q5)
- `test_seed.py`:
  - the four made-up people, one without a display name
  - every record names who added and changed it
  - automatic entries name the person behind the change
  - `reset` keeps the people's ids
  - the reset test runs under a second

**Signing in**

- `test_sign_in.py` (new):
  - Every route in the app's own route list refuses no token, a malformed one, an expired one, one signed with another key, one with the wrong audience and an anonymous one, with 401 and the message, apart from the three open routes (Q9).
  - A malformed body with no token gets 401, not 422.
  - `/api/local/sign-in` signs in a made-up person, refuses any other id with 422, and doesn't exist in the Supabase setup.
  - `/api/sign-in-settings` in both setups.
  - `/api/me` gives the person and today.
- `test_tokens.py` (new): Supabase's tokens against key sets the test makes and serves through a stubbed fetch, with no network:
  - ES256 and RS256
  - a key the backend doesn't have yet, which makes it fetch the keys again
  - a key that isn't there at all, which doesn't fetch again within 30 seconds
  - the issuer
- `test_people.py` (new):
  - A first request adds the person.
  - A new name in the token updates them on every record they added.
  - An unchanged token writes nothing.
  - No display name means the email (R26).

**Who added and changed it**

- `test_who.py` (new):
  - For each kind of record and each kind of change, who added and last changed it, and when (R25): add, edit, an edit that changes nothing, a stage set from the board, a contact becoming a customer, a main contact cleared by R11 and by R12, a move, and a follow-up marked done.
  - A move leaves the other cards' "last changed" alone.
  - A link cleared by a delete (R14, R15) changes nothing.
  - Automatic entries are added by the person whose change made them.
  - A `created_by` or `updated_by` sent in a request is ignored.
  - Records from before sign-in show null.
- `test_records.py`: the updated time test runs on a set clock, under a second.

**Search**

- `test_search.py` (new):
  - "harbor", "HARBOR" and "arbo" all find "Harbor Health".
  - "zoë" finds "Zoë" and "ZOË" but not "Zoe".
  - `%` and `_` match only themselves.
  - Spaces at either end don't count, and an empty `q` gives empty groups.
  - Names that start with the text come first, each part alphabetical.
  - First 5 and the total for each group, and the details for each kind.
  - It needs a sign-in.

**Unchanged, still passing:** the rules, dashboard, delete, validation, timeline and speed tests. The speed check now runs signed in, with a token on every request.

### Vitest

Supabase is never reached: its answers are stubbed `fetch` responses.

**Signing in and the shell**

- `session.test.ts` (new):
  - The stand-in signs in and the token is kept.
  - Supabase's client signs in with a stubbed answer.
  - Sign out forgets the sign-in, calls Supabase's sign-out and clears the query cache.
  - The Supabase client isn't loaded with the stand-in.
- `client.test.ts`: every request carries the token, and a 401 ends the sign-in.
- `SessionGate.test.tsx` (new):
  - Only the background while reading.
  - The sign-in screen when signed out, at any address.
  - After signing in, the page that was asked for.
  - A 401 from any request goes back to the sign-in screen with nothing loaded left on the page.
- `SignInScreen.test.tsx` (new):
  - Supabase's form signs in.
  - "Wrong email or password." for a refused password, with the email kept and the password cleared.
  - "Couldn't sign in…" for any other failure.
  - "Signing in…", and it can't be sent twice.
  - The stand-in lists the four people with names and emails and signs in as the one clicked.
- `TopBar.test.tsx` (new): the search box and the initials are there.
- `router.test.tsx`: routes still mount signed in.

**Who added it, and today**

- `AddedBy.test.tsx` (new): the lines with a person, without one, and for a record from before sign-in.
- `Timeline.test.tsx`: the name after the time.
- `dates.test.ts` and the page tests: late labels, the board's 30-day window and follow-ups use `/api/me`'s today when the browser's date is a day later.

**Search**

- `Search.test.tsx` (new):
  - The list for what's typed, with groups and totals, and a group with no matches left out.
  - The matching part in semibold.
  - The arrow keys and Enter open a record, then the box clears and the list closes.
  - Escape once closes the list, and twice clears the box.
  - Ctrl+K focuses the box, but not with a dialog open.
  - Nothing found, and a failed search.
  - A late answer for older text is ignored.
  - The live region announces the count.
- `highlight.test.ts` (new): the match at the start, the middle and the end, in any case, with accents.
- `shortcut.test.ts` (new): "Ctrl K" and "⌘K".

**The menu and the theme**

- `UserMenu.test.tsx` (new):
  - The name and email, or only the email.
  - The accessible name.
  - The arrow keys, Enter, Space and Escape, with focus back on the initials.
  - A theme choice keeps the menu open and moves the tick.
  - Sign out.
- `initials.test.ts` (new): "PS" from Priya Shah, one letter for a one-word name, "JO" from jordan@accountable.example, always capitals.
- `theme.test.ts` (new):
  - It starts at System.
  - Each choice is applied and saved.
  - A `light` or `dark` saved before this change still works.
  - System follows the device's setting and its changes.
  - Storage that can't be read or written means System, with nothing in the console.
- `themeScript.test.tsx` (new): the script in `index.html`, run from the file. Dark for `dark` and light for `light`. For `system`, nothing saved, an unknown value or unreadable storage, it follows the device, dark or light.
- `Sidebar.test.tsx`: no "Dark mode" switch.

**Unchanged, still passing:** the color token test, every screen and dialog test, and the board tests. They now render signed in, through the test helpers.

### Playwright

Each test starts signed in as a made-up person, unless it tests signing in or out. Any console error or warning, and any request that leaves the computer, fails it.

- `sign-in.spec.ts` (new):
  - Signed out, every kind of page shows the sign-in screen with no sidebar or top bar, and every API route answers 401.
  - Choosing a made-up person shows the page that was asked for, and a refresh keeps you signed in.
  - Sign out in the menu goes back to the sign-in screen with nothing left on the page (Phase 3).
- `who.spec.ts` (new): a record added as Priya Shah and then changed as Sam Okafor shows both names on its page and in its timeline. An activity logged as jordan@accountable.example shows the email (R25, R26).
- `search.spec.ts` (new):
  - Finds an organization, a contact and a deal by part of their name in another case.
  - Opens one by mouse and one by keyboard.
  - Ctrl+K from another page.
- `theme.spec.ts` (new, in place of `dark-mode.spec.ts`):
  - Dark in the menu turns the page and the chart's axis labels dark, and a reload keeps it dark on every kind of page.
  - Light after another reload.
  - System follows the device's dark and light without a reload.
  - The no-flash test, for a saved `dark` and for System on a dark device.
- `accessibility.spec.ts`: axe finds nothing serious on the sign-in screen, the open search list and the open menu, in both modes, as well as the screens and dialogs it already covers.
- `screens.spec.ts`: the sign-in screen and the top bar fit at 1280 by 720.
- `speed.spec.ts`: every screen is still ready within a second, signed in, on the production build (Q3).
- The other specs run unchanged, signed in through the fixtures.

### By hand, since no test reaches Supabase

These cover success criteria 6 and 7 and the Postgres side.

- `npm run live` against Supabase:
  - The first start makes the tables and adds the sample data.
  - Signing in with the owner's email and password.
  - A wrong password shows "Wrong email or password."
  - The owner's name on a new record.
  - Search with an accented name.
  - The theme.
  - Sign out.
  - A clean console throughout.
- Render: the deploy builds and starts, the health check passes, and signing in works at the onrender.com address.
- `npm run dev` with the network off: the stand-in signs in and every page works.
- `npm run check` with `.env` filled in, and again without it, both pass with no request to Supabase. The tests and `test_setups.py` show they never read it.

All seven success criteria are covered: 1 by `test_setups.py` and the check runs above, 2 by `test_sign_in.py` and `sign-in.spec.ts`, 3 by `test_who.py` and `who.spec.ts`, 4 by `test_search.py` and `search.spec.ts`, 5 by the theme tests and `theme.spec.ts`, and 6 and 7 by hand.
