# Status

The MVP's Build stage is done: all eight phases in `docs/plan.md`, each with its check passed. Next is the Test stage, where the project owner uses the app the way a salesperson would and signs it off (criterion 8).

- **Plan:** done. `docs/intent.md` has the answers from the interview.
- **Design:** `docs/spec.md` is written and its five concerns are answered. Three mockups of the dashboard and pipeline are in `docs/mockups/`, each with a screenshot beside it: A (sidebar workspace), B (top bar and Midnight hero) and C (icon rail, today first). The chosen design is Mockup A's layout and dashboard, with Mockup C's funnel and pipeline board. It's in `docs/mockups/d-chosen.html` and recorded in section 3.11 of `docs/spec.md`.
- **Build:** `docs/plan.md` has the files, the phases, the risks, the tests and a traceability matrix.
  - Phases 0 to 4: the skeleton and commands, the database, rules and API, the sample data, the frontend foundations, and the organization, contact and deal screens with their timelines.
  - Phase 5: the pipeline board at `/pipeline`. Cards drag by mouse or keyboard (Space, the arrow keys, Space) to any place in any column. The figures change on drop, and a failed save puts the card back with a message. A drop in Won or Lost asks about the close date, and each column has "Add deal". `e2e/pipeline.spec.ts` passes three runs in a row.
  - Fixed along the way: stage and status pills and some small text showed at 14px instead of 12px, because `cn` didn't know the theme's own text sizes. The page now keeps the scrollbar's space even when it doesn't scroll, so a column that grows during a drag can't shift the board sideways.
  - Phase 6: the dashboard at `/`. The four figures, revenue won by month, the funnel of value reaching each stage, deals won by month, follow-ups (overdue and coming up, with a done box) and the latest 10 entries from every timeline. `e2e/dashboard.spec.ts` checks the figures against sums worked out from the deals, and that marking a deal won moves "Won this month" and this month's point and bar.
  - Phase 7, finish and check:
    - The last four specs: `reset.spec.ts`, `screens.spec.ts`, `accessibility.spec.ts` and `speed.spec.ts`. What they found and fixed: the record picker's popover had no accessible name. At full size the board drew slower than it needed to, because dnd-kit measured every card while nothing was being dragged and redrew each card's content on every registration.
    - Speed: `speed.spec.ts` times a production build of the frontend, which the e2e setup builds and serves on port 5181. In `npm run dev`, React's development mode does several times the work for each element. At the full size of 1,000 deals, the board takes about 0.7 to 1.3 seconds there, against 0.35 to 0.7 in the build. The sample data's board is unaffected. Drawing only the cards near the screen would get `npm run dev` under a second too, at some cost in complexity and for screen readers; that's the owner's call.
    - Focus ring: the sidebar's ring is Sea Green, not the Cerulean in spec 3.6.11, because Cerulean on Midnight only reaches about 3:1. `accessibility.spec.ts` accepts that in the sidebar only.
    - The traceability matrix is checked row by row. The one gap, the industry suggestions (2.1.3), now has a test in `organizations.spec.ts`.
    - A fresh copy, made from the files a commit would hold, installs with `npm install` and opens on the dashboard with the sample data from `npm run dev`.
    - Claude walked through criteria 1 to 7 in Chrome as a salesperson would: every section and action, each screen checked by eye, and no errors in the console. It also opened the app once in Edge 158. Changes kept after a restart, and `npm run seed` put the sample data back while the app was running. Fixed along the way:
      - The Contacts table wrapped names and phone numbers onto two lines, even at 1440 wide, because email addresses can't wrap and took the room. Names and phones now stay on one line, and an email breaks before the @ when space is short. `expectNoHorizontalScroll` now also checks that no table runs past its panel, which a first try at this fix did at 1280.
      - Working out the database's path created `data/`, so one pytest test left an empty `data/` behind. The folder is now made only when the database is opened.
      - The keyboard-move test could press an arrow key before dnd-kit was listening, because its keyboard sensor adds the key listener in a setTimeout after the pick-up. The test now waits for that. A person can't press the next key that quickly.
    - Test runs: with the latest code, `npm test` passed twice in a row from an empty `data/`, with Vitest 100, pytest 159 and Playwright 60 each time, and `data/` stayed absent. Earlier runs lost the odd browser test while the laptop's Wi-Fi dropped and reconnected every 15 to 40 seconds: Chrome cancelled requests with `net::ERR_NETWORK_CHANGED`, or held new connections for a couple of seconds. The app and the tests use only this computer, so the clean pair was run with the Wi-Fi off. If a browser test fails with that error, rerun it on a steady network.

## Install and run

1. Install these first, if they aren't on the computer already:
   - Node.js 24 or later, from nodejs.org
   - uv, the Python tool, from docs.astral.sh/uv
   - Chrome or Edge. The tests use Chrome.
2. In this folder, run `npm install` once. It installs everything else, Python included.
3. Run `npm run dev`. The app opens in the browser at http://127.0.0.1:5173 with the sample data. Stop it with Ctrl+C.
4. To start again from the sample data, run `npm run seed`. It works with the app running or stopped; refresh the page afterwards.
5. To run every test, run `npm test`. It uses its own copy of the data, so it never changes yours.
