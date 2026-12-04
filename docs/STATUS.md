# Status

The MVP's Build stage is done: all eight phases in `docs/changes/mvp/plan.md`, each with its check passed. Next is the Test stage, where the project owner uses the app the way a salesperson would and signs it off (criterion 8).

- **Plan:** done. `docs/changes/mvp/intent.md` has the answers from the interview.
- **Design:** `docs/spec.md` was written and its five concerns were answered. Three mockups of the dashboard and pipeline are in `docs/mockups/`, each with a screenshot beside it: A (sidebar workspace), B (top bar and Midnight hero) and C (icon rail, today first). The chosen design is Mockup A's layout and dashboard, with Mockup C's funnel and pipeline board. It's in `docs/mockups/d-chosen.html` and recorded in section 3.11 of `docs/spec.md`.
- **Build:** `docs/changes/mvp/plan.md` has the files, the phases, the risks, the tests and a traceability matrix.
  - Phases 0 to 4: the skeleton and commands, the database, rules and API, the sample data, the frontend foundations, and the organization, contact and deal screens with their timelines.
  - Phase 5: the pipeline board at `/pipeline`. Cards drag by mouse or keyboard (Space, the arrow keys, Space) to any place in any column. The figures change on drop, and a failed save puts the card back with a message. A drop in Won or Lost asks about the close date, and each column has "Add deal". `e2e/pipeline.spec.ts` passes three runs in a row.
  - Fixed along the way: stage and status pills and some small text showed at 14px instead of 12px, because `cn` didn't know the theme's own text sizes. The page now keeps the scrollbar's space even when it doesn't scroll, so a column that grows during a drag can't shift the board sideways.
  - Phase 6: the dashboard at `/`. The four figures, revenue won by month, the funnel of value reaching each stage, deals won by month, follow-ups (overdue and coming up, with a done box) and the latest 10 entries from every timeline. `e2e/dashboard.spec.ts` checks the figures against sums worked out from the deals, and that marking a deal won moves "Won this month" and this month's point and bar.
  - Phase 7, finish and check:
    - The last four specs: `reset.spec.ts`, `screens.spec.ts`, `accessibility.spec.ts` and `speed.spec.ts`. What they found and fixed: the record picker's popover had no accessible name. At full size the board drew slower than it needed to, because dnd-kit measured every card while nothing was being dragged and redrew each card's content on every registration.
    - Speed: `speed.spec.ts` times a production build of the frontend, which the e2e setup builds and serves on port 5181. In `npm run dev`, React's development mode does several times the work for each element. At the full size of 1,000 deals, the board takes about 0.7 to 1.3 seconds there, against 0.35 to 0.7 in the build. The sample data's board is unaffected. Drawing only the cards near the screen would get `npm run dev` under a second too, at some cost in complexity and for screen readers; that's the owner's call.
    - Focus ring: the sidebar's ring is Sea Green, not Cerulean, because Cerulean on Midnight only reaches about 3:1. Spec 3.6 now says so. `accessibility.spec.ts` accepts that in the sidebar only.
    - The traceability matrix is checked row by row. The one gap, the industry suggestions (2.1.3), now has a test in `organizations.spec.ts`.
    - A fresh copy, made from the files a commit would hold, installs with `npm install` and opens on the dashboard with the sample data from `npm run dev`.
    - Claude walked through criteria 1 to 7 in Chrome as a salesperson would: every section and action, each screen checked by eye, and no errors in the console. It also opened the app once in Edge 158. Changes kept after a restart, and `npm run seed` put the sample data back while the app was running. Fixed along the way:
      - The Contacts table wrapped names and phone numbers onto two lines, even at 1440 wide, because email addresses can't wrap and took the room. Names and phones now stay on one line, and an email breaks before the @ when space is short. `expectNoHorizontalScroll` now also checks that no table runs past its panel, which a first try at this fix did at 1280.
      - Working out the database's path created `data/`, so one pytest test left an empty `data/` behind. The folder is now made only when the database is opened.
      - The keyboard-move test could press an arrow key before dnd-kit was listening, because its keyboard sensor adds the key listener in a setTimeout after the pick-up. The test now waits for that. A person can't press the next key that quickly.
    - Test runs: with the latest code, `npm test` passed twice in a row from an empty `data/`, with Vitest 100, pytest 159 and Playwright 60 each time, and `data/` stayed absent. Earlier runs lost the odd browser test while the laptop's Wi-Fi dropped and reconnected every 15 to 40 seconds: Chrome cancelled requests with `net::ERR_NETWORK_CHANGED`, or held new connections for a couple of seconds. The app and the tests use only this computer, so the clean pair was run with the Wi-Fi off. If a browser test fails with that error, rerun it on a steady network.
- **`npm test` runs every suite:** it used to chain the three suites with `&&`, so a failing unit test meant the browser tests never ran. It now runs them one after another with `concurrently --max-processes 1`, ends with a table of each suite's exit code, and exits non-zero if any failed. A first run showed this working: pytest failed, the browser tests still ran, and `npm test` exited 1. The failure was `test_commands.py` pinning the old script text. It now checks the order, one suite at a time, and that nothing stops on a failure. After that, `npm test` passed: Vitest 100 (17 files), pytest 159, Playwright 60. AGENTS.md now says to run it before calling work done.
- **Compared with the chosen mockup:** the dashboard and pipeline were measured against `docs/mockups/d-chosen.html` in Chrome at 1440 wide, element by element. Most spacing was an eighth too small: `html` had `font-size: 14px`, and Tailwind's spacing is in rem, so every `p-4`, `gap-6` and `h-10` came out at 3.5px steps instead of 4px (nav items 35px instead of 40, padding 21px instead of 24). The 14px now sits on `body` only. Also matched to the mockup:
  - the wordmark's and figures' line heights, and 1.4 line height for small text
  - 20px between panels; spec 3.6 now says 20px too
  - grey rings on overdue follow-up boxes, which were Raspberry; the date beside them stays Raspberry
  - Midnight icons on light grey for notes, calls and emails, which were muted on the page grey
  - bars at 60% of each month's slot
  - the pipeline header's and cards' last few pixels
  - Kept on purpose: short amounts in the four figures, as spec 3.6 says, since a full amount over $10M doesn't fit a figure at 1280 wide; and 10 recent activity entries, as spec 2.3 says, where the mockup shows 9.
  - With the full 12px cell padding, the Contacts table ran 0.67px past its panel at 1280. Table cells now have 10px each side, close to the 10.5px they had before.
  - `npm test` passed afterwards: Vitest 100, pytest 159, Playwright 60.
- **Two browser tests that failed now and then**, found from their traces in `e2e/.tmp/results`:
  - Contacts, adding at each status: after a click on Customers, Add contact opened as Qualified, the filter before. React Router applies navigations as React transitions, which wait behind a click, so the address changed at once but the page still showed Qualified 280ms later, when Add contact was clicked. The form keeps the status it opens with. The status filter now asks the router to show the change at once (`flushSync`), so whatever is clicked next sees the new filter. A new test in `contacts.spec.ts` slows the CPU six times and clicks Customers then Add contact straight away: before the fix it opened as a lead in 3 runs of 4 (the other lost the Wi-Fi first), and now it starts as a customer in 4 of 4.
  - Pipeline, an empty column still takes a card: the test looked for the card in Lost right after the drop. The save took 16ms, so the close date question was already open, and an open dialog hides the board from screen readers and from `getByRole`. The card was in Lost and saved. The test now answers the question first, then looks.
  - The router gets `flushSync` from a small wrapper in `src/lib/flushSync.ts` rather than from `react-router/dom`, because in Vitest that entry loads React Router's CommonJS build next to the ESM one, and 26 unit tests then failed with no router found.
  - `npm test` passed afterwards: Vitest 100, pytest 159, Playwright 61.
- **Review of the `mvp` branch against `main`**, following `docs/REVIEW.md`. All four findings are fixed:
  - **Important: two saves at the same moment, and one fails.** Every request's transaction started with a plain `BEGIN` (`backend/db.py`). A save reads first, then writes, and SQLite can't turn that read into a write once another request has written in between: it fails at once with "database is locked", whatever the busy timeout. Against a real server on a spare database, 30 rounds of two "mark done" requests sent together gave 24 failures (500) in 60. The same test with `BEGIN IMMEDIATE` gave none. In the app, the follow-up box says "Couldn't update the follow-up" or a card jumps back.
  - **The first start could leave an empty app.** `create_app` made the tables in one transaction and loaded the sample data in another. If the first `npm run dev` stopped between the two, the next start found the tables, took the database as existing, and showed no sample data until `npm run seed`.
  - **The API answered requests addressed to any host.** Listening on 127.0.0.1 keeps other computers out, but a web page using DNS rebinding could still read contacts' names, emails and phones from port 8000. Current Chrome asks before a public site reaches localhost, so the risk was low.
  - **Nit:** `docs/changes/mvp/plan.md`'s script table still showed the old `test` chain with `&&` and `wait-on http://`, where `package.json` uses `concurrently --max-processes 1` and `http-get://`.
  - The fixes:
    - A request that changes data (anything but GET, HEAD and OPTIONS) now starts its transaction with `BEGIN IMMEDIATE`, so two saves at once wait their turn. Reads keep a plain `BEGIN` and still run side by side.
    - `create_app` makes the tables and loads the sample data in one transaction.
    - `TrustedHostMiddleware` answers only requests addressed to 127.0.0.1 or localhost, on any port; any other host gets 400. The Vite proxy passes the browser's own `127.0.0.1:5173` along, so the app is unaffected. Spec Q7 and the plan say so now.
    - The plan's script table matches `package.json`.
  - Nine new tests in `test_startup.py`: two saves sent together, 30 times; a first start that fails while loading the sample data; and the hosts that are and aren't answered. With the old `db.py` and `main.py` put back, five of them fail (the paired saves with SQLite's "database is locked"), and with the fixes all pass.
  - `npm test` passed afterwards: Vitest 100, pytest 168, Playwright 61.
- **Second review of the `mvp` branch**, following `docs/REVIEW.md`. Nothing Important. One minor bug and two nits, all fixed:
  - **Bug: `npm run seed` could fail with "database is locked" while the app was saving.** This had the same cause as the first review's Important finding. `reset` started its transaction with a plain `BEGIN` and read which tables existed before it dropped them. A save the app committed in between made the seed fail at once. Nothing was lost, and running the seed again worked. Against a writer saving every few milliseconds, 40 resets failed 2 and 5 times in two runs. `reset` now starts with `BEGIN IMMEDIATE`, like the app's saves, and the same run fails 0 times. A new test in `test_seed.py` has the app save just as the seed drops its first table. It failed 3 times in 3 before the fix and passes after it, with the save succeeding too. App startup doesn't need the same change, because it writes only when the database is new.
  - **Nit:** the organization name on a pipeline card isn't a link, though spec 2.3 said every record name is. The whole card links to its deal, and a link can't contain another link. Spec 2.3 and the plan now name this as the one exception.
  - **Nit:** the sidebar's focus ring is Sea Green for contrast, but spec 3.6 and plan 3.6.11 said Cerulean. Both now say Sea Green in the sidebar.
  - `npm test` passed afterwards: Vitest 100, pytest 169, Playwright 61.
- **The docs, reorganized for future changes,** on the `harness` branch. No code changed.
  - `intent.md` and `plan.md` moved into `docs/changes/mvp/`. Each later change gets its own `docs/changes/<branch name>/` folder, with its own intent and plan.
  - `docs/spec.md` now describes the whole product as it stands, and it's the authority on it. It starts with the problem statement from the intent, who uses Accountable and what it doesn't do yet. The design stage's concerns are folded into the sections they settled. The table that mapped the intent's success criteria is gone, because those criteria belong to the MVP change.
  - The spec now also covers what was built but wasn't written down in it: the health route, how saves and the seed take turns on the database, the 400 for other hosts, the board's keyboard steps and screen reader messages, the "Couldn't load" message with Try again, the messages after a save or delete, going back to the list after deleting from a record's page, and the table and scrollbar details from the walk-through.
  - Section, rule and quality numbers such as 3.7, R12 and Q7 haven't changed, because code comments and tests cite them. Section 1 is new, and "Later" is now section 4.
  - The MVP's intent and plan are kept as they were written. The plan's traceability matrix numbers its rows against the spec of that time: the concerns C1 to D7, the old sections 1, 4 and 5, and rows such as 2.3.4 that count requirements within a section. To read it alongside that spec, use `git show 016e064:docs/spec.md`.
  - AGENTS.md says to read `docs/spec.md` first, and only the current branch's change folder. REVIEW.md has a new pass that flags code the spec doesn't describe.
  - `npm test` passed afterwards: Vitest 100, pytest 169, Playwright 61.
- **Coding standards:** the project owner wrote `docs/STANDARDS.md`. AGENTS.md points to it, and REVIEW.md has a pass that checks each change against it.
- **`npm run check`**, on the `harness` branch: every check, then every test, in one command. Spec 3.9 lists the checks and their rules, and AGENTS.md says to run it before calling work done.
  - It runs Prettier, ESLint, ruff format, ruff check, tsc, ty and gitleaks, then `npm test`'s three suites. Vitest and pytest now fail below 80% coverage. `npm run check:quick` skips the end-to-end tests, and `npm run format` fixes the formatting.
  - Setup choices:
    - ESLint is version 10. jsx-a11y hasn't added 10 to its supported versions, but it uses none of the APIs that 10 removed, so `package.json` overrides its peer range.
    - TypeScript 7 has no JavaScript API, so typescript-eslint reads the code with TypeScript 6. That's installed at the root under the name `typescript`, while the frontend's `tsc` stays on 7.
    - `.gitattributes` keeps LF line endings on every computer. Git for Windows' default `autocrlf` checked files out with CRLF, and Prettier's check rejects those, so a fresh clone on Windows would have failed.
    - gitleaks scans git history with its default rules, then the files on disk, skipping the git-ignored `.env` and `.venv/`. Its own list already skips installed Python packages on Mac and Linux, but not Windows' `.venv\Lib\site-packages`, where it flagged two lines of SQLAlchemy.
    - In `e2e/` only, ESLint's `no-empty-pattern` allows an empty `{}` as a parameter. Playwright needs one for a fixture that uses no other fixture. The owner chose this.
    - Vitest runs on half the logical cores. With one worker per core, the CPU was overloaded: on this 8-core laptop, dialog tests that take 0.7s alone took over 5s and timed out, with or without coverage. With half as many workers, the whole suite finishes a little sooner and its slowest test takes about 2s.
  - What the checks found, all fixed with no disable comments or ignores:
    - Formatting: Prettier changed most frontend and e2e files, mostly wrapping lines past 100 characters, and ruff format changed 25 backend files.
    - ESLint: four form functions had a complexity over 15: the contact form at 35, the deal form at 33, the organization form at 19, and the activity form at 16. They now get their starting values from a plain function, and the organization pickers moved into their own components.
    - ESLint, autoFocus: the four dialogs no longer use the autoFocus prop. Radix puts focus on Name by itself. In the activity dialog it would land on the Note radio, even when editing a call, so that dialog uses Radix's own focus hook to start on Description, as before.
    - ESLint, other findings: the record picker's combobox now says which list it controls. The three forms use `useWatch` in place of `watch`. The one warning left is TanStack Table's `useReactTable`, which has no alternative; warnings don't fail the check.
    - ruff: 24 findings under ruff 0.17's default rules. The biggest was `build` in `seed.py`, at complexity 47. It's now a list of steps, and the sample data is identical before and after, compared table by table on four days, leap day included.
    - ty, 31 findings:
      - New ids are read back with `RETURNING`.
      - The PATCH models type their fields as `X | None`. The API behaves the same: 1,703 request bodies gave the same answers before and after. The one difference is that `/openapi.json` now lists null as allowed for those fields, although the API still refuses it with the same message.
      - The 13 `# type: ignore` comments in `schemas.py` are gone.
    - Coverage: frontend unit tests covered 36%. 26 new test files cover every page, dialog, the dashboard and its charts, the board by keyboard and mouse, the routes and the API client, through what a person sees, with only `fetch` stubbed. The backend was already at 98%.
  - A bug found by the new board tests and fixed: after a drop, the board ignores clicks for 60ms, because a mouse drag ends with one. If the board closed in that time, its timer outlived it and could stop the next board ignoring the click that ends a drag, which then opened the deal. The board now clears the timer when it closes. A new test fails without the fix.
  - Noticed, not changed:
    - Spec 2.5 says every note, call and email in a timeline has Edit and Delete, but an organization's timeline is read-only on purpose, according to a comment in `Timeline.tsx`.
    - The deal form's "Choose the organization first." hint isn't linked to the Main contact picker, so screen readers don't read it.
    - A card moved into another column is briefly announced as "place 1 of 1" before the correct "place 1 of 2".
  - `npm run check` passed afterwards: every check clean, then Vitest 317 (43 files), pytest 171 and Playwright 61. Frontend coverage is 98.8% of statements, 96.7% of branches, 99.4% of functions and 99.4% of lines; backend coverage is 98.1%.

## Install and run

1. Install these first, if they aren't on the computer already:
   - Node.js 24 or later, from nodejs.org
   - uv, the Python tool, from docs.astral.sh/uv
   - Chrome or Edge. The tests use Chrome.
   - gitleaks, for `npm run check` only, from github.com/gitleaks/gitleaks (on Windows, `winget install Gitleaks.Gitleaks`; on a Mac, `brew install gitleaks`)
2. In this folder, run `npm install` once. It installs everything else, Python included.
3. Run `npm run dev`. The app opens in the browser at http://127.0.0.1:5173 with the sample data. Stop it with Ctrl+C.
4. To start again from the sample data, run `npm run seed`. It works with the app running or stopped; refresh the page afterwards.
5. To run every test, run `npm test`. It uses its own copy of the data, so it never changes yours. It runs all three suites even if one fails, and the table at the end shows which failed.
6. To run every check as well as every test, run `npm run check`. `npm run format` fixes any formatting it finds.
