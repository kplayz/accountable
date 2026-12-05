# Commands and tooling

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.9 Commands

| Command | Does |
|---|---|
| `npm install` | once, on a new computer: installs the frontend packages, then runs `uv sync` for the Python ones, and sets up the pre-commit hook |
| `npm run dev` | starts the backend and the frontend together with `concurrently` and opens the browser at `http://127.0.0.1:5173`; Ctrl+C stops both. It uses the local database and the local stand-in sign-in, reads no settings and needs no internet connection (3.13) |
| `npm test` | runs Vitest, then pytest, then Playwright, all three even if one fails; it ends with a table of each suite's exit code and fails if any failed |
| `npm run seed` | resets the local database to the sample data. It only ever uses the local database, `ACCOUNTABLE_DB` or `data/accountable.db`, so it can't reset the data on Supabase |
| `npm run live` | runs the app on this computer the way Render does, against Supabase, with the settings in `.env`: it builds the frontend, then starts the backend, which serves it at `http://127.0.0.1:8080`. Ctrl+C stops it. It needs an internet connection (3.13) |
| `npm run build` | builds the frontend into `frontend/dist`. Render runs it, and so does `npm run live` |
| `npm start` | starts the backend against Supabase, serving the built frontend: Render's start command (3.13) |
| `npm run check` | runs every check, then every test, one at a time and all of them even if one fails: Prettier, ESLint, ruff format, ruff check, tsc, ty, gitleaks, then the three suites of `npm test`. It ends with a table of each step's exit code and fails if any failed |
| `npm run check:quick` | the same without the end-to-end tests |
| `npm run format` | fixes the formatting with Prettier and ruff format |

- Before the first `npm install`, a computer needs Node.js 24 or later, uv, and Chrome or Edge. The tests need Chrome, and `npm run check` needs gitleaks. `npm run live` also needs `.env`, filled in from `.env.example` (3.13).
- The checks and their rules:
  - Prettier, 100 characters wide, formats `frontend/`, `e2e/` and `.claude/hooks/`; ruff format, also 100 wide, formats `backend/`.
  - ESLint covers `frontend/`, `e2e/` and `.claude/hooks/` with the recommended rules of ESLint, typescript-eslint, React Hooks and jsx-a11y. In `e2e/` only, an empty `{}` is allowed as a parameter, because Playwright needs one for a fixture that uses no other fixture.
  - ruff check covers `backend/` with ruff's default rules.
  - No function may have a cyclomatic complexity over 15: ESLint's `complexity` rule and ruff's C901.
  - tsc checks the frontend's types and ty the backend's.
  - gitleaks scans git history with its default rules, then the files on disk with `.gitleaks-worktree.toml`, which skips only the git-ignored `.env` and `.venv/`. A committed `.env` still fails the history scan.
  - TypeScript 7 has no JavaScript API, so typescript-eslint reads the code with TypeScript 6, installed at the root as `typescript` (an alias of `@typescript/typescript6`). The frontend's own `tsc` is TypeScript 7.
- The hooks:
  - Before each commit, lefthook's pre-commit hook formats the staged files that `npm run format` covers and adds them back to the commit. Then, all at once, it runs ESLint and ruff check on the staged files, tsc and ty on the whole app, since a change in one file can break the types in another, and gitleaks with its default rules on the staged changes. It skips the tests, so it stays quick. A failure stops the commit. `git commit --no-verify` skips the hook.
  - When Claude Code finishes a turn, `.claude/hooks/check-on-stop.mjs` runs `npm run check:quick`. If a step fails, Claude gets that step's output and carries on to fix it. It blocks once a turn at most: when Claude stops again, the hook lets it stop without running the checks again.
  - Before Claude Code edits a file or runs a shell command, `.claude/hooks/protect-env.mjs` refuses any change to a file named `.env`, in any folder and in any case. It also refuses any shell command that names `.env`, because a command's text can't show whether it reads or writes. `.env.example` and other names are unaffected. If the hook itself fails, the edit or command is blocked.
- The subagents, in `.claude/agents/`. Both run on Sonnet and change nothing:
  - `reviewer` reviews a branch, a commit or a range of commits against `docs/REVIEW.md` and reports Important findings, then at most five nits. It has Read, Grep, Glob and Bash. Before each of its shell commands, `.claude/hooks/reviewer-read-only.mjs`, set in its own file, lets through only commands that read: git's `diff`, `log`, `show`, `status`, `grep`, `blame`, `shortlog`, `ls-files`, `ls-tree`, `cat-file`, `rev-parse`, `rev-list`, `merge-base`, `describe`, `range-diff` and `branch` to list, and `cat`, `head`, `tail`, `wc`, `ls`, `pwd`, `cd`, `echo`, `cut`, `tr`, `diff`, `grep`, `rg`, `find`, `sort` and `uniq`, joined by `|`, `&&` or `;`. It refuses a redirection into a file, a command inside another, a variable set in front of a command, the options of those programs that write a file or run another program (such as `--output`, `find -delete` and `rg --pre`), PowerShell, and anything it can't read for certain. It checks each word as written, so it also refuses a `$` outside single quotes and an unquoted `{` or `}`, which the shell would rewrite before running, as `--outpu{t,t}=x` becomes `--output=x`. A wildcard such as `*` is allowed, since it only becomes the names of files already there. If the hook itself fails, the command is blocked. Claude Code runs a subagent's own hooks only once the folder is trusted.
  - `ui-check` opens the app that `npm run dev` is running with the Playwright MCP server (`.mcp.json`), and checks each page of 2.3 at 1280 by 720, in light mode and then dark mode, against the brand skill and the spec. That includes the sign-in screen, the top bar, the search list and the menu under your initials. It signs in by clicking a made-up person on the local stand-in's screen, so it needs no password and never reaches Supabase, and it picks the theme in the menu. It saves a full-page screenshot of each in `.playwright-mcp/`, which git ignores, reads the console and the network requests, measures fonts and colors in the page, and reports what's broken and what's off-brand. It has Read, Grep, Glob and the browser tools it needs, but none that types into a form or drags. It opens the search list by pressing keys in the search box. It doesn't add, change or delete data, and it leaves the theme as it found it.
- CI: on every push to any branch, GitHub Actions runs `.github/workflows/ci.yml`, one job named `check` on GitHub's Ubuntu runner. It uses no secrets and never reaches Supabase.
  - First it installs gitleaks, a pinned version checked against its SHA-256, and scans the whole git history, so a leaked secret fails the run before anything else is installed.
  - Then it installs Node.js 26 and the latest uv, runs `npm ci` and `npm run check:quick`: every check and the unit tests, without the end-to-end tests. Those run only through `npm run check` or `npm test` on a computer of the owner's.
- `docs/STATUS.md` has an "Install and run" section with these steps, written for someone non-technical.
