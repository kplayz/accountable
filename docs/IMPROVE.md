# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change:
   - the review's findings, fixed or still open
   - the change's entry in `docs/STATUS.md`, especially what was fixed along the way, what went beyond the plan and what was noticed but not changed
   - what the person corrected and what the checks caught. A new session won't remember the build, so read the person's messages and the "Errors and fixes" part of each summary in this change's Claude Code transcripts (`~/.claude/projects/`, the newest files for this project).
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead, but ask the person before changing a check or a hook. To tell whether a mistake has happened before, look in "Seen once" below and in the earlier entries of `docs/STATUS.md`.
3. Add each mistake seen for the first time to "Seen once", in a line, and take out any entry that has just become a rule.
4. Remove anything out of date, in the harness docs and in "Seen once".
5. Say in `docs/STATUS.md` what this round changed, and tell the person what you suggest but didn't change.
6. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

- Wording on screen that holds in one mode only: "so far is lighter" under the bar chart, where the bar is darker in dark mode (dark mode).
- A spare dev server left running from a probe kept the end-to-end servers from starting (dark mode).
