# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Tests

Run `npm test` before calling a piece of work done, and make it pass. It runs every test:

- `npm run test:web`: frontend typecheck and unit tests (Vitest)
- `npm run test:api`: backend unit tests (pytest)
- `npm run test:e2e`: end-to-end tests in Chrome (Playwright, `e2e/`)

It runs all three even if one fails, ends with a table of each suite's exit code, and exits non-zero if any failed. The end-to-end tests start their own servers on ports 8100, 5180 and 5181 with their own database, so nothing else needs to be running and your data is never touched.
