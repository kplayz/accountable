// Claude Code runs this before each file edit and shell command (see .claude/settings.json), and it
// refuses any change to a file named .env, which holds the owner's secrets.
//
// A shell command can write a file in too many ways to tell a write from a read, so it refuses any
// command that names .env. Claude isn't allowed to read .env either (permissions.deny), so nothing
// it may do is lost. A command that reaches .env without naming it, such as a script, gets through:
// the hook only sees the command's text.

import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";

const REASON =
  ".env holds the owner's secrets, so Claude doesn't change it. Ask the owner to make the change.";

// The file's own name, in any case. Windows ignores trailing dots and spaces, and ".env:name" is a
// stream inside .env, so those count too.
const ENV_FILE = /^\.env[. ]*(:.*)?$/i;

// ".env" on its own in a command, not part of a longer name such as .env.example or process.env.
const ENV_IN_COMMAND = /(?<![\w.-])\.env(?![\w-]|\.[\w-])/i;

// The last part of a path. path.win32 splits on both / and \, so a Windows path reads the same on
// Linux and macOS, such as in the tests on CI.
const fileName = (filePath) => path.win32.basename(filePath);

function isEnvFile(filePath) {
  if (ENV_FILE.test(fileName(filePath))) return true;
  try {
    // A link to .env under another name.
    return ENV_FILE.test(fileName(realpathSync(filePath)));
  } catch {
    return false; // A file that doesn't exist yet links nowhere.
  }
}

function refuses({ tool_name, tool_input = {} }) {
  if (tool_name === "Bash" || tool_name === "PowerShell") {
    return ENV_IN_COMMAND.test(tool_input.command ?? "");
  }
  const filePath = tool_input.file_path ?? tool_input.notebook_path;
  return typeof filePath === "string" && isEnvFile(filePath);
}

try {
  if (refuses(JSON.parse(readFileSync(0, "utf8")))) {
    const output = {
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: REASON,
      },
    };
    process.stdout.write(JSON.stringify(output));
  }
} catch (error) {
  // Exit code 2 blocks the tool call: if this hook can't tell, the edit doesn't happen.
  process.stderr.write(`The .env guard couldn't read the tool call, so it blocked it: ${error}\n`);
  process.exit(2);
}
