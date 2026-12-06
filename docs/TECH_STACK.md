This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend uses SQLAlchemy Core with no raw SQL, brings the tables up to date with Alembic migrations as it starts, and fills a new database with the sample data.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

It runs on the web: Supabase provides sign-in (Supabase Auth) and the database (Postgres), and the app is deployed to Render's free plan, where the backend serves the built frontend. On a computer, for development, it keeps the data in a local SQLite database file and signs in with a local stand-in, with no internet connection.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together, on a computer
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the local database to the sample data
- `npm run live` runs the app on a computer against Supabase, the way Render runs it, with the settings in `.env`

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
