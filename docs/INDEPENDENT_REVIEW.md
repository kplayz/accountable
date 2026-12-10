# Independent review: `multi-user` against `main`

Reviewed at `e4a0cc9`, following `docs/REVIEW.md`. Style is left out.

**4 Important findings and 4 nits. Fix 1 to 3 before merging, and decide on 4.**

| #   | Important finding                                           | Where it bites                 |
| --- | ----------------------------------------------------------- | ------------------------------ |
| 1   | One large open deal breaks the dashboard                    | Render and `npm run live`      |
| 2   | A brief Supabase outage deletes a good sign-in              | Render and `npm run live`      |
| 3   | A link can make the backend connect to any network share    | `npm run live` on Windows      |
| 4   | A gitleaks check was loosened with no approval on record    | The repo's checks              |

## Scope

This branch has Phase 1 of the plan's three. Search, the top bar, the menu with Sign out and the System theme aren't built, so success criteria 4 and 5 in `intent.md` aren't met yet. The spec marks each gap "Not built yet", so they aren't counted as findings. Commit `7c68c09` is titled "sign-in, search and the user menu" but only has the sign-in. The Phase 1 gate also still waits on the owner's `npm run live` check and first deploy to Render.

## Important

### 1. One large open deal breaks the dashboard on Postgres

`backend/api/dashboard.py:41` (bugs)

Expected revenue is worked out with `sum(deals.value * deals.probability)`. On Postgres both columns are 32-bit integers, and so is their product, so anything over 2,147,483,647 raises `integer out of range`.

A $30,000,000 deal in Negotiation (75%) is enough, and values up to $100,000,000 are allowed. `GET /api/dashboard` then fails for everyone, and the landing page can't load until someone edits or deletes that deal.

SQLite uses 64-bit integers, so every test passes.

**Fix:** widen one side before multiplying: `func.sum(cast(deals.c.value, BigInteger) * deals.c.probability)`.

**Evidence:** the query compiled for Postgres is `sum(deals.value * deals.probability)`, and the migrations make both columns `INTEGER`. Not run on a real Postgres.

### 2. A brief Supabase outage deletes a good sign-in

`frontend/src/api/session.ts:99-109` and `:163-165`, `frontend/src/api/client.ts:61` (bugs)

This happens when the access token has run out, renewing it fails because Supabase can't be reached (a network error, or a 502, 503 or 504), and Accountable's own backend still answers:

1. `accessToken()` returns `null`, the same as when signed out.
2. `api()` sends the request with no token and gets 401.
3. `signInRefused(null)` finds that `null === null` and calls `signOut()`.
4. `signOut({ scope: "local" })` deletes the saved session, including its refresh token, which was still good.

The person has to type their password again, and loses anything unsaved. Spec 2.8 says a sign-in lasts until Sign out. The backend already takes care not to sign people out during a Supabase outage, by answering 503 instead of 401 (3.12), but the frontend signs them out anyway.

**Fix:** when the renewal fails for a retryable reason (`isAuthRetryableFetchError`, which auth-js exports), have `accessToken()` throw instead of returning `null`. The request then fails like any other offline request and the sign-in stays. `readSavedSignIn()` needs to catch it too. Add a test: `session.test.ts` covers going offline only while signing in.

**Evidence:** ran the app's own `session.ts` and `client.ts` with the real `@supabase/auth-js` 2.120.0 in Vitest, stubbing only `fetch`:

```text
backend /api/organizations with a token -> 200
supabase /auth/v1/token -> network error
backend /api/organizations WITHOUT a token -> 401
saved sign-in afterwards: DELETED
```

### 3. With `npm run live` on Windows, a link can make the backend connect to any network share

`backend/main.py:88` (security)

`(root / path).resolve()` runs before the check that the path is inside `dist`. A path that starts with `\\` replaces `root` altogether, so `resolve()` asks Windows to open it. For `\\some-host\share`, Windows connects to `some-host` and by default offers it your Windows login (an NTLM hash, which can be cracked offline).

No sign-in is needed, and the host check passes because the request really is addressed to 127.0.0.1. A web page could trigger it by sending your browser to `http://127.0.0.1:8080/%5C%5Csome-host%5Cshare` while `npm run live` is running. Render runs Linux, so it isn't affected.

**Fix:** before touching the disk, serve `index.html` for any path that has a drive or a root (`if PurePath(path).anchor`). Or look the path up in a list of the built files made at startup.

**Evidence:** `GET /%5C%5Cattacker.invalid%5Cshare%5Cx` with no token reached `realpath` with `\\attacker.invalid\share\x`. The probe stopped it there, so nothing left the computer. `test_serving.py` tries `..` and local paths, but no network paths.

### 4. A gitleaks check was loosened with no approval on record

`.gitleaks-worktree.toml:12-15` (AGENTS.md)

AGENTS.md says to fix what a check finds instead of weakening it ("no disable comments, ignores or config changes") and to ask the owner first. The build added an allowlist for the stand-in's two key files, although `plan.md` said this file wouldn't change. `docs/STATUS.md:195` explains why, but doesn't say the owner was asked, as it does for other decisions.

The change itself looks reasonable: two exact paths, both git-ignored, and the history scan still catches a committed key.

**Fix:** the owner approves it and `STATUS.md` says so, or it comes out. If it was already approved, only the note is missing.

## Nits

1. **The database connection doesn't require TLS** (`backend/settings.py:72-78`). Unless `DATABASE_URL` says otherwise, the driver uses `sslmode=prefer`, which falls back to plain text if the other end claims it has no TLS. Someone in between could then get the database password. Add `sslmode=require`.
2. **Long text gets a 500 on Postgres** (`backend/schemas.py:134-166`). The API doesn't limit industry, job title, phone or website, but their columns are `VARCHAR(200)`, `(200)`, `(100)` and `(500)`, which Postgres enforces and SQLite doesn't. The forms do limit them, except that a website of 493 to 500 characters typed without `https://` goes over once the backend adds it.
3. **People can rename themselves** (`backend/auth.py:273-275`). The name comes from `user_metadata`, which any signed-in person can change through Supabase with the publishable key. They could take a colleague's name, and every record they added or changed would show it. If that's acceptable for this team, R26 should say so.
4. **`render.yaml` sets no region** (`render.yaml:3-10`), so Render uses its default, Oregon. Q3 wants Render and Supabase in the same region, and a service can't be moved later, so set it before the first deploy.

## Checked, no finding

- A forged `Host` header doesn't get past the sign-in check. This matters because most `GET` routes and every `DELETE` route rely on the middleware alone. Four forged values all got 401.
- Migration `0002` rebuilds the SQLite tables and keeps all seven CHECK constraints.
- The dashboard funnel's `GROUP BY` should be fine on Postgres: psycopg gives both copies of the `CASE` the same placeholders.
- Four likely ways of mistyping `DATABASE_URL`, such as leaving quotes around it, fail at startup without printing the password.

## Not covered

- Nothing ran against Supabase or a real Postgres. Setting up a throwaway local server was blocked by Claude Code's auto mode.
- This review read the changed application code but only some of the tests, and didn't run the test suites.
