# Architecture and repository layout

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.1 Architecture

```
Browser: React app (Vite dev server, 127.0.0.1:5173)
   |   /api/...  JSON, proxied by Vite to the backend
FastAPI backend (127.0.0.1:8000)
   |   SQLAlchemy Core
SQLite file: data/accountable.db
```

- The backend owns every rule in 2.2. The frontend repeats only what it needs to respond at once: the board's figures, late labels, the 30-day window and the probability filled in by the stage.
- On start, the backend creates any missing tables. If the database is new, meaning it had no `organizations` table, it fills it with the sample data, in the same transaction as the tables, so a first start that stops halfway leaves nothing behind. It never decides by whether the tables are empty, so a user who deletes everything doesn't get the sample data back on the next start.
- Every SQLite connection switches foreign keys on (`PRAGMA foreign_keys = ON`), so the database enforces the deletes in 3.3. Rules that aren't simple cascades, such as R6 and R12, run in the backend inside the same transaction as the change.
- Each request gets one connection inside one transaction. The database runs in WAL mode with a 5-second busy timeout. A request that changes data takes the write lock as its transaction starts (`BEGIN IMMEDIATE`), and so does `npm run seed`, so two saves made at the same moment wait their turn instead of one failing with "database is locked". Reads still run side by side.
- The database path comes from the `ACCOUNTABLE_DB` environment variable and defaults to `data/accountable.db` under the repo root. The `data/` folder is made when the database is first opened, and it's git-ignored.

## 3.2 Repository layout

```
package.json          npm scripts; workspaces: ["frontend"]
pyproject.toml        Python project, ruff and coverage settings; uv.lock beside it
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
  main.py             FastAPI app, routers, startup, the health check
  db.py               engine, table definitions, connection setup
  settings.py         database path, today()
  rules.py            stages, probabilities, moves, what a delete affects
  timeline.py         the timeline queries, shared by the routes and the dashboard
  schemas.py          Pydantic request and response models
  api/                one module per kind of record, plus dashboard.py
  seed.py             sample data; run with `uv run python -m backend.seed`
  tests/              pytest
frontend/
  index.html          sets the saved mode before the page draws (3.5)
  src/app/            routes, layout, sidebar, the dark mode switch
  src/api/            fetch client and TanStack Query hooks
  src/components/     shared pieces (listed in 3.5)
  src/pages/          one per screen
  src/lib/            money, dates, stages: plain functions with unit tests
  src/styles/         brand tokens, for light and dark mode
e2e/                  Playwright Test config and tests
data/                 the database file (git-ignored)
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
