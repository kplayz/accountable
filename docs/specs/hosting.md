# Where it runs: settings, Supabase and Render

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.13 Where it runs

**The three setups**

| | `npm run dev`, `npm run seed` and the tests | `npm run live` | Render |
|---|---|---|---|
| Database | SQLite: `data/accountable.db`, or the tests' own file | Postgres on Supabase | Postgres on Supabase |
| Sign-in | the local stand-in, with made-up people | Supabase Auth | Supabase Auth |
| Frontend | the Vite dev server | built, and served by the backend | built, and served by the backend |
| Address | `http://127.0.0.1:5173` | `http://127.0.0.1:8080` | `https://<service name>.onrender.com` |
| Settings | none needed; `npm run dev` also takes the two OpenRouter lines of `.env` | `.env` | entered in Render |
| Today (R24) | the computer's date | the computer's date, or the date in `TEAM_TIME_ZONE` if `.env` sets it | the date in `TEAM_TIME_ZONE` |
| Internet | only for the Copilot | needed | needed |

**Which setup.** The command that starts the backend decides, never which settings happen to be set:

- `npm run dev`, `npm run seed` and the tests always use the local setup. They ignore any Supabase settings in the environment, so they can't reach Supabase, with or without the settings in `.env`.
- `npm run live` and Render always use Supabase. The backend refuses to start if any of the three Supabase settings is missing, and says which ones, without ever printing a setting's value. A blank setting counts as missing. An unknown `TEAM_TIME_ZONE` also stops it, with a message that doesn't print the value.
- `npm start` refuses to start without `PORT`, and points to `npm run live`. Render always sets `PORT`, and a computer usually doesn't, so `npm start` doesn't listen on every address of a computer by mistake (Q7).
- `npm run live` reads `.env`. `npm run dev` reads only `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` from it, and nothing else in the file reaches it. `npm run seed` and the tests don't read it, and the tests run with no OpenRouter key even if the computer's environment has one.
- A missing OpenRouter key doesn't stop any setup from starting. The Copilot says it isn't set up (2.10).

**Settings**

| Setting | Set in | What it is |
|---|---|---|
| `DATABASE_URL` | `.env` and Render | the Postgres connection string for Supabase's session pooler, from the project's "Connect" panel. The pooler works over IPv4, which Render and most home networks have. It holds the database password, so it's a secret |
| `SUPABASE_URL` | `.env` and Render | the project's address, `https://<project>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `.env` and Render | the project's publishable key. It's made to be public, and the browser gets it from the backend (3.4) |
| `TEAM_TIME_ZONE` | Render, and optionally `.env` | the team's time zone for "today" (R24), as a name such as `America/New_York` |
| `OPENROUTER_API_KEY` | `.env` and Render, optional | the key for the Copilot's model. It's a secret |
| `OPENROUTER_MODEL` | `.env` and Render, optional | the model the Copilot uses. Blank or unset means `openrouter/free` |
| `ACCOUNTABLE_DB` | the tests | the local setup only: where the SQLite file is (3.1) |

- `.env.example` lists the three Supabase settings with placeholders, and `TEAM_TIME_ZONE`, `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` as optional lines, commented out, as a guide to filling in `.env`.
- `DATABASE_URL` is pasted as Supabase gives it. The backend reaches Postgres through psycopg 3, so it rewrites a `postgresql://` or `postgres://` connection string to `postgresql+psycopg://` itself.
- `.env` is git-ignored. gitleaks skips it on disk, and its scan of git history would catch it if it were ever committed (3.9).

**OpenRouter.** The owner makes an account and a key at openrouter.ai. Free models may be served by providers that keep what they're sent or train on it, and the account's privacy settings decide whether those are used. The Copilot sends what's typed and the records it looks up, so set this with real customer data in mind.

**Supabase.** These are done once, by hand, in Supabase's dashboard:

- New sign-ups are turned off, so nobody can make an account with the publishable key (Q10).
- The project signs its tokens with asymmetric keys, its JWT signing keys, so the backend can check tokens with the public keys alone (3.12).
- Each person is added under Authentication, Users, with an email, a password and a display name (R26).

And these happen by themselves:

- The first start against the empty database makes the tables and adds the sample data (3.1, 3.8). Supabase starts with the sample data. Nothing moves the data in a local copy to Supabase.
- The migrations turn on row level security, with no policies, on every table the app makes, the migrations' own record included (3.3). So Supabase's Data API can't reach the data (Q10). The backend connects as the tables' owner, which row level security doesn't limit.

Supabase's free plan pauses a project after a week with no use. While it's paused, the app can't start or sign anyone in, until the owner restores the project in the dashboard. A start that can't reach the database stops with a message to check `DATABASE_URL` and whether the project is paused, and never prints the setting.

**Render.** `render.yaml` describes one web service on the free plan:

- Build: `npm ci`, which also installs the Python packages, then `npm run build`, which builds the frontend.
  - **Not tried yet, waiting on the owner's first deploy:** whether Render's Node runtime has uv and Python 3.12, which `npm ci` needs for the Python packages. If it has no uv, the build command will need to install it first.
- Start: `npm start`. The backend brings the database up to date (3.3), adds the sample data if the database is new, then serves the built frontend and the API. It listens on all addresses at the port Render gives it, as Render requires.
- Health check: `/api/health`, which needs no sign-in.
- `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `TEAM_TIME_ZONE`, `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` are entered in Render's dashboard. The file names them, with `sync: false`, and never holds their values.
- The service answers at its onrender.com address, over HTTPS.
- **Until the menu is built,** in Phase 3 of the `multi-user` change, there's no Sign out on screen, so a sign-in stays in that browser (2.8). Sign in on Render only on a computer of your own.
- Render builds from a GitHub repository that the owner's Render account can reach, and deploys each push to its branch.
- On the free plan, the service stops after 15 minutes without a visit, and the next visit waits about a minute while it starts again (Q3).

**`npm run live`** runs the app on this computer the way Render does. It reads `.env`, runs `npm run build`, then starts the backend as `npm start` does, but listening only on 127.0.0.1, at port 8080 (Q7). Port 8080 leaves 8000 free, so it can run beside `npm run dev`.

**Serving the built app.** With `npm run live` and on Render, the backend serves the built frontend from `frontend/dist`:

- `/api/...` routes as before (3.4). An `/api/...` address that isn't a route gets a JSON 404, or 405 for a request other than GET, once signed in.
- The built files, such as scripts, styles and fonts, at their own addresses, with their media types listed in the backend rather than taken from the computer's own list, which can have none for `.woff2`.
- The frontend's `index.html` for any other address, so its router shows the page, or "Page not found" (2.3). It's sent with `Cache-Control: no-cache`, so the browser checks for a new build each time.
- The backend lists the built files once, as it starts, and looks each address up in that list, never on disk. So no address reaches a file outside `frontend/dist`, and on Windows an address such as `/%5C%5Chost%5Cshare` can't make the backend connect to a network share and offer it the Windows login. A new build shows after a restart, which `npm run live` and each deploy to Render do anyway.
- FastAPI's `/docs`, `/redoc` and `/openapi.json` are off, so those addresses get `index.html` too (3.4).
- If there's no build, the backend stops as it starts, with "Run `npm run build` first".
