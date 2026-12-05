# Testing

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.10 Testing

- **Vitest** covers:
  - the functions in `src/lib`: money format, dates, late, the 30-day window, board figures and moves, stage probabilities, search, websites, the form schemas and the dashboard's wording
  - the confirm-delete wording, the status filter, the data table, the activity form, and when the close date question appears and what it says
  - the dark mode switch: it starts light, switches both ways by click and by Space, saves the choice, starts from a saved choice, and keeps working when the choice can't be saved
  - the script in `index.html`, run from the file itself: dark for a saved `dark`, light for `light`, nothing saved, an unknown value or storage that can't be read, and it reads back what the switch saved
  - the colors, worked out from the tokens in `index.css` whether or not a screen shows them: in both modes, every text color on every surface it sits on, each pill's text on its tint and each column heading's text on its fill reach 4.5:1. Every token the stages and charts name exists. And no color value outside `index.css`, and no `dark:` class
  - every screen, dialog and form through what a person sees and does, with only `fetch` stubbed: the record and list pages, the dashboard and its charts, the pipeline board with keyboard and mouse moves, the app's routes and sidebar, and the API client
  - It runs in a time zone west of UTC, so a date that slips by a day shows up.
- Both unit test suites measure coverage, and each fails below 80%: Vitest on lines, branches, functions and statements of `frontend/src` (tests and test helpers aside), and pytest on lines and branches of `backend/` (its tests aside).
- **pytest** runs against a temporary database with a fixed "today", set through `ACCOUNTABLE_TODAY`, which only the tests use. It covers:
  - every rule in 2.2
  - the dashboard figures for a small hand-made data set
  - delete counts and cascades
  - validation errors
  - card order after moves
  - startup, two saves at the same moment, and the hosts that are and aren't answered (Q7)
  - the sample data, on several awkward days such as the 1st of January and a leap day
  - a speed check at the full size in Q3, built by `backend/tests/fullsize.py`
  - the Claude Code hooks in `.claude/hooks/`: which edits and commands the `.env` guard refuses and which it lets through, that the stop hook sends back only the failing steps and blocks only once, and which commands the reviewer's guard lets through and which it refuses
- **Playwright Test** uses the installed Chrome (`channel: "chrome"`).
  - It starts its own backend on port 8100 and frontend on 5180, with its own database, freshly seeded before each test, so it never clashes with `npm run dev`. The speed checks use a production build of the frontend on port 5181.
  - It goes through every screen and action the way a salesperson would.
  - A dark mode test turns the switch on and checks that the page and the chart's axis labels have turned dark, reloads and checks it's still dark on every kind of page, then turns it off and checks that light mode is back after another reload (2.7).
  - A no-flash test saves dark mode and loads the production build with its script replaced by an empty one. The page is still dark, with the dark class and background, so a reload can't flash light before the app's code runs.
  - Any console error or warning fails the test, and so does any request that leaves the computer (Q1).
  - axe checks every screen and dialog for accessibility problems (Q8), in light mode and again in dark mode, once any fade on the page has finished, so it judges the colors people see.
  - When the `CI` environment variable is set, it also writes an HTML report, with the traces of failed tests, to `e2e/.tmp/report`. CI on GitHub no longer runs these tests (3.9), so nothing uses this report now. Whether to keep it is for the owner to decide.
- No test touches `data/accountable.db`.
