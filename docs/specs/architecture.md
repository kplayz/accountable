# Architecture and repository layout

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.1 Architecture

With `npm run dev` and in the tests:

```
Browser: React app (Vite dev server, 127.0.0.1:5173)
   |   /api/...  JSON with the sign-in token, proxied by Vite to the backend
FastAPI backend (127.0.0.1:8000), with the local stand-in sign-in
   |   SQLAlchemy Core
SQLite file: data/accountable.db
```

On Render, and with `npm run live`:

```
Browser: the built React app  ------------------------>  Supabase Auth
   |   /api/...  JSON with the sign-in token               (sign in, renew, sign out)
FastAPI backend, which also serves the built app  ---->  Supabase Auth's public keys
   |   SQLAlchemy Core                                      (to check tokens)
Postgres on Supabase
```

In every setup, the backend also calls OpenRouter over HTTPS for the Copilot, when a key is set (3.14).

Section 3.13 says which command runs which, and with what settings.

- The backend owns every rule in 2.2. The frontend repeats only what it needs to respond at once: the board's figures, late labels, the 30-day window and the probability filled in by the stage. It takes "today" from the backend for those (R24).
- Every API request carries the sign-in token, and the backend checks it before anything else (Q9, 3.12).
- On start, the backend brings the database up to date by running any migrations it hasn't run yet (3.3). If the database is new, meaning it had no `organizations` table, it also fills it with the sample data, in the same transaction as the tables, so a first start that stops halfway leaves nothing behind. It never decides by whether the tables are empty, so a team that deletes everything doesn't get the sample data back on the next start.
- Each request gets one connection inside one transaction. Rules that aren't simple cascades, such as R6, R12 and R25, run in the backend inside the same transaction as the change.
- Saves take turns, so two saves made at the same moment wait for each other instead of one failing or both working from the same stale state. Reads still run side by side.
  - **SQLite:** the database runs in WAL mode with a 5-second busy timeout. A request that changes data takes the write lock as its transaction starts (`BEGIN IMMEDIATE`), and so does `npm run seed`, so a save never fails with "database is locked".
  - **Postgres:** a request that changes data takes one lock for the whole app as its transaction starts, a transaction-level advisory lock (`pg_advisory_xact_lock(20261203)`), which Postgres lets go when the transaction ends. A small team's saves are few enough that waiting for one at a time costs nothing anyone would notice.
  - On both, any transaction opened as a write (`db.WRITES`) takes the lock: a save, `npm run seed`, the migrations as the backend starts, and adding or updating a person from their token (3.12). So two copies of the app starting at once take turns, and the second finds no migration left to run.
- Foreign keys: every SQLite connection switches them on (`PRAGMA foreign_keys = ON`), so the database enforces the deletes in 3.3. Postgres always enforces them.
- **One app, two databases.** The same code runs on SQLite and on Postgres, through SQLAlchemy Core with no raw SQL in its queries. Where the two differ, the backend handles both, and the API answers the same:
  - comparing text whatever its case, for search (R27): SQLite's own case folding covers only A to Z. **Not built yet:** this comes with search, in Phase 2 of the `multi-user` change
  - how saves take turns, above
  - how times and true or false are stored
  - Postgres-only steps, such as turning on row level security (Q10), which run only on Postgres
- The tests run on SQLite only and never reach Supabase (3.10). So the Postgres side is checked by running `npm run live` against Supabase.
- In the local setup, the database path comes from the `ACCOUNTABLE_DB` environment variable and defaults to `data/accountable.db` under the repo root. The `data/` folder is made when the database is first opened, and it's git-ignored. Against Supabase, the connection comes from `DATABASE_URL` (3.13).

## 3.2 Repository layout

```
package.json          npm scripts; workspaces: ["frontend"]
pyproject.toml        Python project, ruff and coverage settings; uv.lock beside it
render.yaml           the Render web service (3.13)
.env.example          the Supabase and OpenRouter settings, with placeholders (3.13)
eslint.config.mjs     ESLint for frontend/, e2e/ and .claude/hooks/
.prettierrc.json      Prettier
.gitleaks-worktree.toml  what gitleaks skips on disk (3.9)
.gitattributes        LF line endings everywhere
lefthook.yml          the pre-commit hook (3.9)
.github/workflows/ci.yml  CI on GitHub Actions (3.9)
.claude/
  settings.json       Claude Code's permissions and hooks (3.9)
  agents/             the reviewer and ui-check subagents (3.9)
  hooks/              the hooks' scripts
  skills/BRAND/       the brand skill
backend/
  main.py             FastAPI app, routers, startup, the health check, serving the built frontend
  serve.py            starts the Supabase setup: `npm start` on Render, `npm run live` on a computer (3.13)
  db.py               engines for SQLite and Postgres, table definitions, connection setup, the stamps
  migrate.py          brings the database up to date as the backend starts (3.3)
  migrations/         Alembic's env.py, and in versions/ one migration for each change to the tables (3.3)
  settings.py         which setup it runs in, its settings, today()
  auth.py             checking tokens, the local stand-in, and people (3.12)
  who.py              who added and last changed a record, as the API sends them (R25, R26)
  copilot.py          the call to OpenRouter and the instructions to the model (3.14)
  copilot_tools.json  the Copilot's tools, as the model is given them
  rules.py            stages, probabilities, moves, what a delete affects, and saving only what changed (R25)
  timeline.py         the timeline queries, shared by the routes and the dashboard
  schemas.py          Pydantic request and response models
  api/                one module per kind of record, plus dashboard.py, search.py, copilot.py and sign_in.py
  seed.py             sample data; run with `uv run python -m backend.seed`
  tests/              pytest
frontend/
  index.html          sets the saved theme before the page draws (3.5)
  src/app/            routes, layout, sidebar, top bar, search, the menu, the sign-in screen
  src/api/            fetch client, sign-in, and TanStack Query hooks
  src/components/     shared pieces (listed in 3.5)
  src/copilot/        the Copilot's panel, tools and confirm cards (3.14)
  src/pages/          one per screen
  src/lib/            money, dates, stages, initials: plain functions with unit tests
  src/styles/         brand tokens, for light and dark mode
  dist/               the built frontend (git-ignored)
e2e/                  Playwright Test config and tests
data/                 the local database file and the stand-in's key (git-ignored)
docs/
  spec.md             the spec's summary and index
  specs/              the spec's area files, one per area
  changes/<branch>/   each change's intent.md and plan.md
  mockups/            the design mockups (3.11)
  STATUS.md           what's done, and how to install and run
  REVIEW.md           the review policy
  IMPROVE.md          improving the harness at Deploy, before the merge
  TECH_STACK.md       the stack
```

**Not built yet:** `backend/api/search.py`, and in `frontend/src/app/` search and the menu, come in Phases 2 and 3 of the `multi-user` change, and `initials` in `src/lib/` with the menu in Phase 3. Until then `src/app/` also has `ThemeToggle`, the sidebar's "Dark mode" switch, and `src/lib/search.ts` is only the tables' own filter (2.4).
