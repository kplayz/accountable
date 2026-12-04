# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands: what it's for, what it does, how it looks and how it's built.

- `docs/spec.md`: the product as it stands
- `docs/changes/<branch name>/`: one folder for each change, named after its branch, with its `intent.md` (what the change is for) and `plan.md` (how it's built)
- `docs/STANDARDS.md`: how code is written in this repo. Follow it in every change.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Read only the current change's folder: the one named after the branch you're on (`git branch --show-current`). The other folders in `docs/changes/` are finished changes, so don't read them. If there's no folder for the current branch, the spec is all you need.

A change updates `docs/spec.md` on its own branch, so that once it merges, the spec describes the product with it.

Update `docs/STATUS.md` when you finish a piece of work

## Tests

`npm test` runs every test:

- `npm run test:web`: frontend typecheck and unit tests (Vitest)
- `npm run test:api`: backend unit tests (pytest)
- `npm run test:e2e`: end-to-end tests in Chrome (Playwright, `e2e/`)

It runs all three even if one fails, ends with a table of each suite's exit code, and exits non-zero if any failed. The end-to-end tests start their own servers on ports 8100, 5180 and 5181 with their own database, so nothing else needs to be running and your data is never touched.

## Checks

Run `npm run check` before calling a piece of work done, and make it pass. It runs Prettier, ESLint, ruff format, ruff check, tsc, ty and gitleaks, then `npm test`'s three suites, each unit suite needing 80% coverage. Like `npm test`, it runs every step and ends with a table of exit codes.

- `npm run check:quick`: the same without the end-to-end tests, for while you work
- `npm run format`: fixes the formatting (Prettier and ruff format)

Fix what a check finds instead of weakening it: no disable comments, ignores or config changes. If a rule doesn't suit the project, ask the owner first.
