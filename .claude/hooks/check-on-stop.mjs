// Claude Code runs this when Claude finishes a turn (see .claude/settings.json). It runs
// `npm run check:quick` and, if a step fails, sends that step's output back to Claude to fix.
//
// It blocks once a turn at most. When Claude stops again after a block, stop_hook_active is true,
// and this lets it stop without running the checks again, so the two can't loop.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";

const LINES_PER_STEP = 150;

const input = JSON.parse(readFileSync(0, "utf8"));
if (input.stop_hook_active) process.exit(0);

const run = spawnSync("npm run check:quick", {
  cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(),
  shell: true,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
});
if (run.status === 0) process.exit(0);

const output = `${run.stdout ?? ""}${run.stderr ?? ""}${run.error ? `\n${run.error}` : ""}`;
// gitleaks colours its output even when it goes to a pipe.
const lines = stripVTControlCharacters(output).split(/\r?\n/);

// concurrently ends each step with "[name] npm run ... exited with code N".
const failed = lines
  .map((line) => /^\[([\w-]+)\] .* exited with code (\S+)$/.exec(line))
  .filter((match) => match && match[2] !== "0")
  .map((match) => match[1]);

const report = failed.length
  ? failed.map((name) =>
      lines.filter((line) => line.startsWith(`[${name}] `)).slice(-LINES_PER_STEP),
    )
  : [lines.slice(-LINES_PER_STEP)];

const reason = [
  `npm run check:quick failed${failed.length ? ` in ${failed.join(", ")}` : ""}.`,
  "Fix what it found without weakening any check (see AGENTS.md), and run the failing steps again " +
    "to confirm. This hook won't run the checks again this turn.",
  ...report.map((stepLines) => stepLines.join("\n")),
].join("\n\n");

process.stdout.write(JSON.stringify({ decision: "block", reason }));
