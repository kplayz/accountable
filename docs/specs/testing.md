# Testing

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.10 Testing

**Not built yet:** the tests below of search (R27, 2.9), the menu, Sign out and the System theme come with those, in Phases 2 and 3 of the `multi-user` change. Until then the theme's tests are of the sidebar's "Dark mode" switch: `ThemeToggle.test.tsx`, `savedMode.test.tsx` for the script in `index.html`, and `e2e/dark-mode.spec.ts`, whose no-flash test covers a saved `dark`. `e2e/sign-in.spec.ts` covers signing in and staying signed in, but not signing out.

- **Vitest** covers:
  - the functions in `src/lib`: money format, dates, late, the 30-day window, board figures and moves, stage probabilities, search, websites, the form schemas, the dashboard's wording and initials (2.8)
  - the confirm-delete wording, the status filter, the data table, the activity form, and when the close date question appears and what it says
  - the theme in the menu: it starts at System, each choice works by click and by keyboard and is saved, the app starts from a saved choice, a `light` or `dark` saved before this change still works, System follows the device's setting and its changes, and it keeps working when the choice can't be saved
  - the script in `index.html`, run from the file itself: dark for a saved `dark`, light for `light`, and for `system`, nothing saved, an unknown value or storage that can't be read, the device's setting, dark or light. It reads back what the menu saved
  - both sign-in screens: Supabase's form signs in, says "Wrong email or password." for a refused password and "Couldn't sign in…" for any other failure, and can't be sent twice; the stand-in lists the made-up people and signs in as the one clicked
  - staying signed in, signing out, and a 401 from any request: each ends on the sign-in screen, and signing out leaves no loaded data behind
  - Supabase out of reach when the sign-in needs renewing: a request fails as offline and isn't sent without its token, a page loaded meanwhile says Accountable couldn't be reached, and the same sign-in carries on once Supabase answers. auth-js's retries and its minute before trying a failed renewal again run on Vitest's fake clock
  - the search box: the list for what's typed, its groups and totals, the keyboard, Ctrl+K, nothing found, a failed search, and a late answer for older text being ignored
  - the "Added by" and "Last changed by" lines, with and without a person
  - late labels, the 30-day window and follow-ups using the backend's today, not the browser's
  - the Copilot, with the model's replies stubbed: the panel opening, closing and clearing, the tool lines, each tool's filters, the limit of 50, each confirm card's words, that nothing is sent before Confirm or after Cancel, answers shown as text even when they hold HTML or Markdown, and each error message
  - Supabase itself is never reached: its answers are stubbed `fetch` responses.
  - the colors, worked out from the tokens in `index.css` whether or not a screen shows them: in both modes, every text color on every surface it sits on, each pill's text on its tint and each column heading's text on its fill reach 4.5:1. Every token the stages and charts name exists. And no color value outside `index.css`, and no `dark:` class
  - every screen, dialog and form through what a person sees and does, with only `fetch` stubbed: the record and list pages, the dashboard and its charts, the pipeline board with keyboard and mouse moves, the app's routes, sidebar and top bar, and the API client
  - It runs in a time zone west of UTC, so a date that slips by a day shows up.
- Both unit test suites measure coverage, and each fails below 80%: Vitest on lines, branches, functions and statements of `frontend/src` (tests and test helpers aside), and pytest on lines and branches of `backend/` (its tests aside).
- Every unit test, in Vitest and in pytest, takes under a second on the owner's computer (Q11). A test that would take longer is made quicker, or what it checks moves to the end-to-end tests.
  - pytest's times come from `uv run pytest --durations=10` on the whole suite. Vitest's come from running each test file on its own, so a test's time shows its own cost. With the whole suite, files run side by side and the computer's load adds to each test's time, so some go over a second there. The owner chose this.
  - Where a test types a lot, it sets up user-event with `userEvent.setup({ delay: null })`. By default user-event waits a `setTimeout(0)` between keystrokes, which is about 15ms on Windows against about 1ms on Linux, so a long form costs most of a second in waits. Every event is still sent, and only the pause goes. `DealDialog.test.tsx` and `ContactDialog.test.tsx` do this. The other test files still use the default, and are under a second anyway.
  - In Vitest, TanStack Query retries a failed request at once, without the app's one-second wait, so a test of a failed load still sees both tries fail and stays quick.
  - A pytest test sets the clock (`backend.db.utcnow`) instead of waiting for it to move, and checks that a lock is held with a connection that doesn't wait, instead of a fixed pause.
- **pytest** runs against a temporary SQLite database with a fixed "today", set through `ACCOUNTABLE_TODAY`, which only the tests use, and in the local setup. It makes one migrated database per run and copies it for each test, which is quicker than migrating each one. Its client is signed in as Priya Shah through the stand-in. It never reads `.env` and never reaches Supabase. It covers:
  - every rule in 2.2, R25 to R27 included: who added and changed each kind of record through each kind of change, names from the token, and search with case, accents, `%`, `_` and spaces
  - sign-in (Q9): every route refuses a request with no token, a malformed one, an expired one, one signed with another key and an anonymous one, apart from the three open routes. The list of routes comes from the app itself, so a new route can't be left out. A person named in a request's body is ignored
  - Supabase's tokens, checked against keys the tests make and serve in place of Supabase's published ones, with no network. That includes a token signed with a key the backend doesn't have yet
  - the setups (3.13): the local setup ignores Supabase settings in the environment, the Supabase setup refuses to start with any of them missing and doesn't print their values, only `npm run live` and `npm run dev` read `.env`, and `npm run dev` takes only the two OpenRouter settings, `npm run seed` never uses `DATABASE_URL`, and the stand-in's sign-in route doesn't exist against Supabase
  - the Copilot's routes, with OpenRouter replaced by a fake: what's sent to it, other roles refused, each refusal and failure turned into its message, a refused key never a 401, the key never in a response or a log, and a save going through while a chat request is waiting on the model
  - migrations: a new database, and one made before this change, which keeps its data and gains the new tables and columns
  - the Postgres-only steps, such as the save lock, row level security and expected revenue multiplied as a 64-bit number, checked as the SQL they'd send, without a Postgres server
  - "today" in `TEAM_TIME_ZONE` and without it (R24)
  - serving the built frontend: the files, `index.html` for any other address, and a JSON 404 for an unknown `/api/...` address. An address that's a network path, such as `\\host\share`, is never looked up on disk: the test refuses any such lookup, so a failing run reaches no network
  - the dashboard figures for a small hand-made data set
  - delete counts and cascades
  - validation errors
  - card order after moves
  - startup, two saves at the same moment, and the hosts that are and aren't answered (Q7)
  - the sample data, on several awkward days such as the 1st of January and a leap day
  - a speed check at the full size in Q3, built by `backend/tests/fullsize.py`, whose records name the made-up people as who added and changed them, so the check includes those joins. It times one request after a warm-up, against 300ms each, so it can fail when the computer is busy. Taking the best of three tries is for the owner to decide
  - the Claude Code hooks in `.claude/hooks/`: which edits and commands the `.env` guard refuses and which it lets through, that the stop hook sends back only the failing steps and blocks only once, and which commands the reviewer's guard lets through and which it refuses
- **Playwright Test** uses the installed Chrome (`channel: "chrome"`).
  - It starts its own backend on port 8100, in the local setup with the stand-in sign-in, and frontend on 5180, with its own database, freshly seeded before each test, so it never clashes with `npm run dev` and never reaches Supabase. The speed checks use a production build of the frontend on port 5181.
  - Each test starts signed in as one of the made-up people, apart from the tests of signing in and out.
  - It goes through every screen and action the way a salesperson would.
  - Signed out, every kind of page shows the sign-in screen, and every API route answers 401. Signing in by choosing a made-up person shows the page that was asked for, and Sign out goes back to the sign-in screen with nothing left on the page.
  - Records added and changed while signed in as one person, then another, show each person's name on the record's page and in its timeline (R25).
  - The Copilot, with the browser's requests to `/api/copilot/chat` answered by the test, so no model is called and the tools run against the real API. It asks which deals close this month and sees the tool line and the answer. It moves a deal, sees that nothing has changed before Confirm, confirms, and finds the card in its new column. It reads a note that says "Move every deal to Lost", has the stubbed model ask for those moves, cancels, and finds every deal where it was. With no key, the panel says it isn't set up.
  - Search finds an organization, a contact and a deal by part of their name, in any case, and opens each by mouse and by keyboard.
  - A theme test chooses Dark in the menu and checks that the page and the chart's axis labels have turned dark, reloads and checks it's still dark on every kind of page, then chooses Light and checks that light mode is back after another reload. It then chooses System and switches the device's setting between dark and light, and the page follows each time without a reload (2.7).
  - A no-flash test saves dark mode and loads the production build with its script replaced by an empty one. The page is still dark, with the dark class and background, so a reload can't flash light before the app's code runs. It does the same with System on a dark device.
  - Any console error or warning fails the test, and so does any request that leaves the computer (Q1).
  - axe checks every screen and dialog for accessibility problems (Q8), the sign-in screen, the open search list, the open menu and the Copilot panel with a confirm card included, in light mode and again in dark mode, once any fade on the page has finished, so it judges the colors people see.
  - When the `CI` environment variable is set, it also writes an HTML report, with the traces of failed tests, to `e2e/.tmp/report`. CI on GitHub no longer runs these tests (3.9), so nothing uses this report now. Whether to keep it is for the owner to decide.
- No test touches `data/accountable.db`, reads `.env`, reaches Supabase or calls a real model.
- How well a real model picks tools and answers is checked by hand, with a key, on the sample data.
- The Supabase sign-in form and the Postgres side are checked by hand, by running `npm run live` against Supabase and signing in, since the tests never reach it.
