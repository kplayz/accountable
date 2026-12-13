# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It's a short summary of the whole product as it stands, with the rules and qualities that hold in every area, and an index of the area files in `docs/specs/`. The area files hold the detail: what each area does, how it looks and how it's built. Then read only the area files the current change touches. The index says what each one covers.

- `docs/spec.md`: the product as it stands, in short, and the index of the area files
- `docs/specs/`: one file per area of the product, such as `docs/specs/deals.md`
- `docs/changes/<branch name>/`: one folder for each change, named after its branch, with its `intent.md` (what the change is for) and `plan.md` (how it's built)
- `docs/STANDARDS.md`: how code is written in this repo. Follow it in every change.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Read only the current change's folder: the one named after the branch you're on (`git branch --show-current`). The other folders in `docs/changes/` are finished changes, so don't read them. If there's no folder for the current branch, the spec is all you need.

A change keeps the spec up to date on its own branch: `docs/spec.md` and every area file the change affects, in the same change, so that once it merges, the spec describes the product with it. If the change needs a new area, add a file for it and put it in the index. If the change leaves something in the spec untrue, such as a gap left for the owner to decide, say so in the spec at that point, not only in `docs/STATUS.md`.

A change built in phases leaves the spec untrue at every gate before its last, because Design writes the spec for the finished change. So at each phase's gate, mark in the spec, at each point, what the later phases haven't built yet and what's there instead, such as "**Not built yet:** …". Take each mark out when its phase builds it. When ui-check or a person finds something the spec describes missing from the screen, check whether the spec marks it before calling it "not built yet".

Before a plan counts on a tool working a certain way, such as which files a config picks up or what an option does, try it. That includes an outside service, such as what its replies hold. If trying it needs the owner, such as their key or their go-ahead to use up a limit, ask them. Until it's tried, mark each point in the spec that counts on it "**Not tried yet:** …", and say in your report what the build took from the documentation alone.

When the build departs from `plan.md`, such as a file built under another name or in another place, update the plan in the same change, since the review checks the change against it.

Update `docs/STATUS.md` when you finish a piece of work

At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md` to improve the harness.

## Tests

`npm test` runs every test:

- `npm run test:web`: frontend typecheck and unit tests (Vitest)
- `npm run test:api`: backend unit tests (pytest)
- `npm run test:e2e`: end-to-end tests in Chrome (Playwright, `e2e/`)

It runs all three even if one fails, ends with a table of each suite's exit code, and exits non-zero if any failed. The end-to-end tests start their own servers on ports 8100, 5180 and 5181 with their own database, so nothing else needs to be running and your data is never touched.

`npm run live` is different: it reaches Supabase, with the owner's real data, so run it only when the owner asks.

An end-to-end test that fails with Chrome's `net::ERR_NETWORK_CHANGED` was cut off by this computer's network reconnecting, which cancels even loads from 127.0.0.1. Rerun it on its own. The cause is already proven (`docs/STATUS.md`), so don't investigate the network again.

On this computer, a server can outlive the command that started it. Stopping a background task leaves its servers running (tried: the backend from `npm run dev:api` still answered 30 seconds after the stop). A check cut off by its time limit left the end-to-end servers up too. So after stopping anything you started, look at what still listens on its ports, 8000 and 5173 for `npm run dev`, and 8100, 5180 and 5181 for the end-to-end tests, and stop what's left by process id. If a test run finds those ports taken, find out what holds them before anything else. It may be another session's run that's still going, so wait for it.

`npm run check` takes longer than a shell command's 10-minute limit. Run it in the background with its output in a file, and wait for it in the foreground in pieces of under 10 minutes, not under `timeout`.

## Checks

Run `npm run check` before calling a piece of work done, and make it pass. It runs Prettier, ESLint, ruff format, ruff check, tsc, ty and gitleaks, then `npm test`'s three suites, each unit suite needing 80% coverage. Like `npm test`, it runs every step and ends with a table of exit codes.

- `npm run check:quick`: the same without the end-to-end tests, for while you work
- `npm run format`: fixes the formatting (Prettier and ruff format)

GitHub Actions runs `npm run check:quick` on every push (`.github/workflows/ci.yml`), so CI doesn't run the end-to-end tests. Only `npm run check` on this computer runs them.

Fix what a check finds instead of weakening it: no disable comments, ignores or config changes. If a rule doesn't suit the project, ask the owner first.

## Hooks

- Before each commit, a git hook (`lefthook.yml`, set up by `npm install`) formats the staged files and adds them back to the commit. Then it runs ESLint and ruff check on them, tsc and ty on the whole app, and gitleaks on the staged changes. It skips the tests. Don't skip the hook with `--no-verify`.
- Claude Code has two hooks, set in `.claude/settings.json` with their scripts in `.claude/hooks/`:
  - When you finish a turn, `npm run check:quick` runs, and if it fails you get the failing steps' output to fix. It blocks only once a turn, so after fixing, run the failing steps again yourself to confirm. Don't end a turn while the end-to-end tests are running in the background, through `npm test`, `npm run test:e2e` or `npm run check`: the hook's checks would run beside them and slow them into timeouts. Keep the turn open until the run finishes.
  - Any edit to `.env` is refused, and so is any shell command that names it, even one that only mentions it, such as `ls .env` or a heredoc that writes a note naming it. Ask the owner to change `.env` or whether it's filled in, and write notes with the Write tool.

## Subagents

Two project subagents live in `.claude/agents/`. Both run on Sonnet, report back and change nothing:

- `reviewer` reviews a branch, commit or range of commits against `docs/REVIEW.md` and reports its findings by severity. A hook in its file, `.claude/hooks/reviewer-read-only.mjs`, lets its shell run only commands that read, such as `git diff`, `git log`, `git show` and `grep`.
- `ui-check` opens the running app with the Playwright MCP server, takes a screenshot of each page in light and dark mode, checks it against the brand skill and the spec, and reports anything off-brand or broken. Start the app first (`npm run dev`) and stop it afterwards. Its screenshots go in `.playwright-mcp/`, which git ignores.
