# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change:
   - the review's findings, fixed or still open
   - the change's entry in `docs/STATUS.md`, especially what was fixed along the way, what went beyond the plan and what was noticed but not changed. A later session of the same change can make part of it untrue, so check it against the transcripts before counting on it.
   - what the person corrected and what the checks caught. A new session won't remember the build, so read the person's messages and the "Errors and fixes" part of each summary in this change's Claude Code transcripts (`~/.claude/projects/`, the newest files for this project). Teammates' and subagents' transcripts are in each session's `subagents/` folder. A session that was never summarized has no "Errors and fixes", so read Claude's reports to the person in it instead: the `text` blocks of its `assistant` entries. Every entry names its branch, so `grep -l '"gitBranch":"<branch>"'` over the `.jsonl` files and the `subagents/` folders lists this change's sessions. Their times are UTC, while `git log main..HEAD` shows local time.
   - whether everything the person asked for was done. A session that picks up with "continue" doesn't have the last one's memory, so a request made near the end of one session can be lost.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead, but ask the person before changing a check or a hook. To tell whether a mistake has happened before, look in "Seen once" below and in the earlier entries of `docs/STATUS.md`. A mistake that a rule already covers, made again, counts too: find where the rule didn't reach and make it say so, rather than adding a second rule. Before a rule or a suggestion rests on a cause that an earlier session gave, try it: a session's explanation isn't always proven.
3. Add each mistake seen for the first time to "Seen once", in a line, and take out any entry that has just become a rule.
4. Remove anything out of date, in the harness docs and in "Seen once".
5. Say in `docs/STATUS.md` what this round changed, and tell the person what you suggest but didn't change.
6. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

- Wording on screen that holds in one mode only: "so far is lighter" under the bar chart, where the bar is darker in dark mode (dark mode).
- The plan updated ui-check's instructions in its last phase, though sign-in, from its first phase, already stopped ui-check at the sign-in screen. A harness file goes in the phase that changes what it has to do (multi-user).
- The reviewer reported a missing test from a search of the test files, without reading them. The test was there (multi-user).
- Python's `Path.write_text` wrote CRLF line endings on Windows, and the files had to be put back to LF (multi-user).
- A session gave the person a cause, hidden scrollbars in headless Chrome, for why the tests missed the funnel's overlap, without trying it. A probe showed the cause was wrong (multi-user).
- The person asked for ui-check before the build was finished. A new session took over the build with "continue", and the request was lost. The build's report didn't say ui-check hadn't run, and the person later asked to fix findings that didn't exist (copilot).
- The review fixes wrote spec marks from the build's entry in `docs/STATUS.md`, which later sessions of the change had made untrue. The owner had put the key in `.env`, and ui-check had seen a real answer. This round corrected the marks (copilot).
